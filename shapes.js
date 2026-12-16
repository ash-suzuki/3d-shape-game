const Shapes = (() => {
  const { Vector3: V, Quaternion: Q, Matrix4 } = THREE
  const Y = new V(0, 1, 0)
  const X = new V(1, 0, 0)
  const turn = (axis, angle) => new Q().setFromAxisAngle(axis, angle)
  const rad = Math.PI / 180
  const all = []

  // Merge coplanar triangles from Three.js into actual polygon faces.
  function platonic(geometry) {
    if (geometry.index) geometry = geometry.toNonIndexed()
    const vertices = [], faces = []
    const positions = geometry.attributes.position
    for (let i = 0; i < positions.count; i += 3) {
      const points = [0, 1, 2].map(j => new V().fromBufferAttribute(positions, i + j))
      const [a, b, c] = points
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      let face = faces.find(f => normal.dot(f.normal) > 1 - 1e-6)
      if (!face) {
        face = {normal, ids: new Set()}
        faces.push(face)
      }
      for (const point of points) {
        let id = vertices.findIndex(v => v.equals(point))
        if (id < 0) id = vertices.push(point) - 1
        face.ids.add(id)
      }
    }
    const polygons = faces.map(({normal, ids}) => {
      const list = [...ids]
      const center = normal.clone().multiplyScalar(normal.dot(vertices[list[0]]))
      const u = vertices[list[0]].clone().sub(center)
      const v = normal.clone().cross(u)
      const angle = i => Math.atan2(vertices[i].dot(v), vertices[i].dot(u))
      return list.sort((a, b) => angle(a) - angle(b))
    })

    // A rotation is fixed by the image of one directed edge. In a regular
    // polyhedron every directed edge is reachable by exactly one rotation.
    function frame(i, j) {
      const x = vertices[i].clone().normalize()
      const z = x.clone().cross(vertices[j]).normalize()
      return new Q().setFromRotationMatrix(new Matrix4().makeBasis(x, z.clone().cross(x), z))
    }
    const inverse = frame(...polygons[0]).invert()
    const rotations = polygons.flatMap(face =>
      face.map((i, k) => frame(i, face[(k + 1) % face.length]).multiply(inverse).normalize()))
    return {vertices, polygons, rotations}
  }

  function polygonal(n, prism) {
    const ids = Array.from({length:n}, (_, i) => i)
    const angles = ids.map(i => 2 * Math.PI * i / n)
    const ring = y => angles.map(a => new V(Math.cos(a), y, Math.sin(a)))
    const vertices = prism ? [...ring(-0.85), ...ring(0.85)] : [...ring(-0.5), new V(0, 1.1, 0)]
    const polygons = [ids]
    if (prism) polygons.push(ids.map(i => i + n).reverse())
    for (const i of ids) {
      const j = (i + 1) % n
      polygons.push(prism ? [j, i, i+n, j+n] : [j, i, n])
    }
    // C_n for pyramids, D_n for prisms (including all base exchanges).
    const rotations = angles.map(a => turn(Y, a))
    if (prism) rotations.push(...rotations.map(q => q.clone().multiply(turn(X, Math.PI))))
    return {vertices, polygons, rotations}
  }

  const edge = 'a：辺の長さ'
  const regular = [
    ['正四面体','せいしめんたい','正四面體','Tetrahedron', THREE.TetrahedronGeometry,'√2 a³ / 12','√3 a²'],
    ['立方体','りっぽうたい','立方體','Cube', THREE.BoxGeometry,'a³','6a²'],
    ['正八面体','せいはちめんたい','正八面體','Octahedron', THREE.OctahedronGeometry,'√2 a³ / 3','2√3 a²'],
    ['正十二面体','せいじゅうにめんたい','正十二面體','Dodecahedron', THREE.DodecahedronGeometry,'(15 + 7√5) a³ / 4','3√(25 + 10√5) a²'],
    ['正二十面体','せいにじゅうめんたい','正二十面體','Icosahedron', THREE.IcosahedronGeometry,'5(3 + √5) a³ / 12','5√3 a²']
  ]
  for (const [ja, kana, zh, en, Geometry, volume, area] of regular) {
    all.push({ja,kana,zh,en,volume,area,note:edge, ...platonic(new Geometry())})
  }

  const numbers = ['三','四','五','六','七','八','九','十']
  const readings = ['さん','し','ご','ろっ','しち','はっ','きゅう','じゅっ']
  const english = ['Triangular','Square','Pentagonal','Hexagonal','Heptagonal','Octagonal','Nonagonal','Decagonal']
  for (const prism of [true, false]) {
    numbers.forEach((num, i) => {
      const n = i + 3
      all.push({
        ja: '正' + num + '角' + (prism ? '柱' : '錐'),
        kana: 'せい' + readings[i] + 'かく' + (prism ? 'ちゅう' : 'すい'),
        zh: '正' + num + '角' + (prism ? '柱' : '錐'),
        en: english[i] + (prism ? ' prism' : ' pyramid'),
        volume: prism ? 'Bh' : 'Bh / 3',
        area: prism ? '2B + Ph' : 'B + Pℓ / 2',
        note: 'B：底面積　 P：底面の周の長さ　 h：高さ' + (prism ? '' : '　 ℓ：側面の三角形の高さ'),
        ...polygonal(n, prism)
      })
    })
    all.push(prism ? {
      ja:'円柱',kana:'えんちゅう',zh:'圓柱',en:'Cylinder',kind:'cylinder',unsigned:true,
      counts:[3,2,0],volume:'πr²h',area:'2πr(r + h)',note:'r：底面の半径　 h：高さ'
    } : {
      ja:'円錐',kana:'えんすい',zh:'圓錐',en:'Cone',kind:'cone',
      counts:[2,1,1],volume:'πr²h / 3',area:'πr(r + ℓ)',note:'r：底面の半径　 h：高さ　 ℓ：母線の長さ'
    })
  }
  all.push(
    {ja:'球',kana:'きゅう',zh:'球體',en:'Sphere',kind:'sphere',counts:[1,0,0],
      volume:'4πr³ / 3',area:'4πr²',note:'r：半径'},
    {ja:'半球',kana:'はんきゅう',zh:'半球體',en:'Hemisphere',kind:'hemisphere',counts:[2,1,0],
      volume:'2πr³ / 3',area:'3πr²',note:'r：半径　 表面積には底面を含む'}
  )
  for (const flat of [true,false]) {
    all.push({
      ja:'楕円球', kana:'だえんきゅう', variant:flat ? '円盤型' : 'ラグビーボール型',
      reading:flat ? 'えんばんがた' : 'ラグビーボールがた',
      zh:flat ? '扁球體' : '長球體', en:flat ? 'Oblate spheroid' : 'Prolate spheroid',
      kind:flat ? 'oblate' : 'prolate',unsigned:true,counts:[1,0,0],
      volume:'4πa²c / 3',
      area:flat ? '2π(a² + c² atanh(e) / e)' : '2π(a² + ac asin(e) / e)',
      note:'a：赤道半径　 c：極半径　 e = √(1 − ' + (flat ? 'c²/a²' : 'a²/c²') + ')'
    })
  }
  for (const shape of all) {
    if (!shape.vertices) continue
    const {vertices, polygons} = shape
    shape.counts = [polygons.length, polygons.reduce((s,p) => s+p.length,0)/2, vertices.length]
    const radius = Math.max(...vertices.map(p => p.length()))
    vertices.forEach(p => p.divideScalar(radius))
  }

  function nearest(shape, target, actual) {
    if (shape.kind === 'sphere') return {angle:0, rotation:actual.clone()}
    if (shape.rotations) {
      let angle = Infinity, rotation
      for (const symmetry of shape.rotations) {
        const q = target.clone().multiply(symmetry)
        const distance = actual.angleTo(q)
        if (distance < angle) {
          angle = distance
          rotation = q
        }
      }
      return {angle:angle/rad, rotation}
    }
    // For surfaces of revolution, minimize over all spins analytically.
    const from = Y.clone().applyQuaternion(actual)
    const to = Y.clone().applyQuaternion(target)
    if (shape.unsigned && from.dot(to) < 0) to.negate()
    const rotation = new Q().setFromUnitVectors(from, to).multiply(actual)
    return {angle:from.angleTo(to)/rad, rotation}
  }

  function round(shape) {
    const target = new Q().random()
    const start = new Q()
    do start.random()
    while (shape.kind !== 'sphere' && nearest(shape,target,start).angle < 35)
    return {target,start}
  }
  return {all,nearest,round,turn,rad}
})()
