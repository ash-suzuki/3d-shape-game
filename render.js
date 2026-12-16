// Leave room for perspective, outlines and antialiasing at maximum size.
const drawingRadius = (w,h,size) => Math.min(w,h)*0.48*size/120

// Convex solids have at most one back and one front surface at any pixel.
// Paint those two layers separately, keeping the true edges of each face.
const drawShape = (() => {
  const {Vector3: V} = THREE
  const camera = new V(0,0,5)
  const light = new V(-0.5,0.8,0.4).normalize()
  const palettes = [
    {hue:215, saturation:11, lightness:72, ink:'#657183', rear:'#637083',
      shine:'#f3f5f8', mid:'#b3bcc7', dark:'#697686'},
    {hue:211, saturation:94, lightness:50, ink:'#0b47ae', rear:'#2364ca',
      shine:'#c7ebff', mid:'#318bfa', dark:'#1047ba'}
  ]
  const tone = (color,l,shift=0) => `hsl(${color.hue+shift} ${color.saturation}% ${l}%)`
  const project = p => {
    const scale = camera.z / (camera.z - p.z)
    return [p.x * scale, -p.y * scale]
  }
  function path(points) {
    const p = new Path2D()
    for (const [x,y] of points) p.lineTo(x,y)
    p.closePath()
    return p
  }

  function polyhedron(ctx, shape, q, color, edges, width) {
    const points = shape.vertices.map(v => v.clone().applyQuaternion(q))
    const projected = points.map(project)
    const layers = [[],[]]
    const lines = new Map()
    for (const face of shape.polygons) {
      const [a,b,c] = face.map(i => points[i])
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      const front = Number(normal.dot(camera.clone().sub(a)) > 0)
      const shade = normal.dot(light)
      const brightness = color.lightness
      const l = front ? brightness + 19 * shade : brightness + 16 + 8 * shade
      const fill = ctx.createLinearGradient(-0.5,-1,0.5,1)
      fill.addColorStop(0, tone(color,l+9,-3))
      fill.addColorStop(1, tone(color,l-7,5))
      layers[front].push({outline:path(face.map(i => projected[i])),fill})
      if (edges) face.forEach((i,k) => {
        const j = face[(k+1)%face.length]
        const key = Math.min(i,j) + ',' + Math.max(i,j)
        if (front || !lines.has(key)) lines.set(key,{i,j,front})
      })
    }
    layers.forEach((faces, side) => {
      ctx.globalAlpha = side ? 0.72 : 0.52
      for (const {outline,fill} of faces) {
        ctx.fillStyle = fill
        ctx.fill(outline)
      }
      ctx.beginPath()
      for (const {i,j,front} of lines.values()) {
        if (side !== front) continue
        ctx.moveTo(...projected[i])
        ctx.lineTo(...projected[j])
      }
      ctx.globalAlpha = side ? 0.97 : 0.8
      ctx.lineWidth = side ? width : width * 0.8
      ctx.strokeStyle = side ? color.ink : color.rear
      ctx.stroke()
    })
  }

  function hull(points) {
    points.sort((a,b) => a[0]-b[0] || a[1]-b[1])
    function half(list) {
      const result = []
      for (const p of list) {
        while (result.length >= 2) {
          const a = result.at(-2), b = result.at(-1)
          if ((b[0]-a[0])*(p[1]-a[1]) > (b[1]-a[1])*(p[0]-a[0])) break
          result.pop()
        }
        result.push(p)
      }
      result.pop()
      return result
    }
    return [...half(points), ...half(points.reverse())]
  }

  function curved(ctx, shape, q, color, edges, width) {
    const {kind, dimensions} = shape
    const rim = [], caps = []
    let highlight = [-0.34,-0.46]
    const eye = camera.clone().applyQuaternion(q.clone().invert())
    const view = p => project(p.applyQuaternion(q))
    function ring(fn) {
      return Array.from({length:240}, (_, i) => {
        const t = 2*Math.PI*i/240
        return fn(Math.cos(t),Math.sin(t))
      })
    }
    function cap(y,r,sign) {
      const circle = ring((x,z) => view(new V(x*r,y,z*r)))
      rim.push(...circle)
      caps.push({outline:path(circle),front:sign*(eye.y-y)>0})
    }
    if (dimensions) {
      const {base,top,r} = dimensions
      cap(base,r,-1)
      if (kind === 'cylinder') cap(top,r,1)
      else rim.push(view(new V(0,top,0)))
    } else {
      // Transform the camera to unit-sphere space. The tangency circle
      // lies on eye · p = 1. Map it back to obtain a smooth silhouette.
      const a = kind === 'prolate' ? 0.57 : 1
      const scale = new V(a,kind === 'oblate' ? 0.48 : 1,a)
      // Use the point whose surface normal faces the half-vector between
      // light and camera. Its motion distinguishes near and far pole tilts.
      const half = light.clone().add(new V(0,0,1)).applyQuaternion(q.clone().invert())
      highlight = view(half.multiply(scale).normalize().multiply(scale))
      const e = eye.clone().divide(scale)
      const center = e.clone().divideScalar(e.lengthSq())
      const r = Math.sqrt(1-center.lengthSq())
      const u = e.clone().cross(Math.abs(e.x)<0.5 ? new V(1,0,0) : new V(0,1,0)).normalize()
      const v = e.clone().cross(u).normalize()
      const tangent = ring((x,z) => center.clone().addScaledVector(u,x*r).addScaledVector(v,z*r))
      if (kind === 'hemisphere') cap(0,1,-1)
      for (const p of tangent) {
        if (kind !== 'hemisphere' || p.y >= 0) rim.push(view(p.multiply(scale)))
      }
    }
    const body = path(hull(rim))
    const gradient = ctx.createRadialGradient(...highlight,0,highlight[0]*0.4,highlight[1]*0.4,1.22)
    gradient.addColorStop(0,color.shine)
    gradient.addColorStop(0.49,color.mid)
    gradient.addColorStop(1,color.dark)
    ctx.globalAlpha = 0.84
    ctx.fillStyle = gradient
    ctx.fill(body)
    if (kind === 'cone') {
      // The generators meet at the tip, even when the projected tip
      // falls inside the base. Shade around it to make the apex legible.
      const [x,y] = view(new V(0,1,0))
      const cone = ctx.createConicGradient(0,x,y)
      for (let i=0; i<=64; i++) {
        const t = i*Math.PI/32
        const l = color.lightness + 4 + 25*(light.x*Math.cos(t)-light.y*Math.sin(t))
        cone.addColorStop(i/64,tone(color,l))
      }
      ctx.globalAlpha = eye.y < dimensions.base ? 0.32 : 0.64
      ctx.fillStyle = cone
      ctx.fill(body)
    }
    for (const {outline,front} of caps) {
      ctx.fillStyle = front ? color.dark : color.mid
      ctx.globalAlpha = front ? 0.38 : 0.19
      ctx.fill(outline)
      if (edges) {
        ctx.strokeStyle = color.ink
        ctx.lineWidth = width
        ctx.globalAlpha = front ? 1 : 0.48
        ctx.stroke(outline)
      }
    }
    if (edges) {
      ctx.globalAlpha = 0.95
      ctx.strokeStyle = color.ink
      ctx.lineWidth = width
      ctx.stroke(body)
    }
  }

  return function draw(canvas, shape, rotation, side, size, edges) {
    const {clientWidth:w, clientHeight:h} = canvas
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    if (!w || !h) return
    if (canvas.width !== Math.round(w*dpr)) canvas.width = Math.round(w*dpr)
    if (canvas.height !== Math.round(h*dpr)) canvas.height = Math.round(h*dpr)
    const ctx = canvas.getContext('2d')
    ctx.resetTransform()
    ctx.clearRect(0,0,canvas.width,canvas.height)
    const radius = drawingRadius(w,h,size)
    ctx.translate(canvas.width/2,canvas.height/2)
    ctx.scale(radius*dpr,radius*dpr)
    ctx.lineJoin = ctx.lineCap = 'round'
    const args = [rotation,palettes[side],edges,Math.max(1.45,radius*0.021)/radius]
    if (shape.kind) curved(ctx,shape,...args)
    else polyhedron(ctx,shape,...args)
  }
})()
