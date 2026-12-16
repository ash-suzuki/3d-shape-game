(() => {
  const {Vector3: V} = THREE
  const {all, round, nearest, rad, turn} = Shapes
  const get = id => document.getElementById(id)
  const model = get('model'), piece = get('piece'), choose = get('choose')
  const edges = get('edges'), size = get('sizeControl'), tolerance = get('tolerance')
  let shape, target, start, raw, displayed, anchor, pointer
  let cleared = false, score = 0

  function paint(canvas, q) {
    drawShape(canvas, shape, q, Number(canvas === piece), +size.value, edges.checked)
  }
  function refresh() {
    paint(model,target)
    paint(piece,displayed)
  }
  function mark(done) {
    cleared = done
    get('success').hidden = !done
    get('hint').hidden = done
    piece.parentElement.classList.toggle('cleared',done)
    if (done) get('count').textContent = ++score
  }
  function check() {
    const limit = +tolerance.value
    // Measure breakaway from the particular snapped pose, even if a
    // neighbouring symmetry is also in range. Keep the raw drag continuous.
    if (anchor && raw.angleTo(anchor) / rad > limit * 1.4 + 2) anchor = null
    if (!anchor) {
      const match = nearest(shape,target,raw)
      if (match.angle <= limit + 1e-7) {
        anchor = match.rotation
        if (!cleared) mark(true)
      }
    }
    displayed = anchor || raw
  }
  function restore() {
    pointer = anchor = null
    raw = start.clone()
    check()
    paint(piece,displayed)
  }
  function load(index) {
    shape = all[index]
    choose.selectedIndex = index
    for (const key of ['ja','kana','variant','reading','zh','en']) get(key).textContent = shape[key] || ''
    const data = [...shape.counts,shape.volume,shape.area]
    document.querySelectorAll('td').forEach((cell,i) => cell.textContent = data[i])
    get('note').textContent = shape.note + (shape.kind ? '　（曲面・曲線も数える）' : '')
    ;({target,start} = round(shape))
    mark(false)
    paint(model,target)
    restore()
  }
  all.forEach(s => choose.add(new Option(s.ja + (s.variant ? '（'+s.variant+'）' : ''))))
  choose.onchange = () => load(choose.selectedIndex)
  get('restore').onclick = restore
  get('advance').onclick = () => {
    const offset = 1 + Math.floor(Math.random() * (all.length-1))
    load((choose.selectedIndex + offset) % all.length)
    piece.focus({preventScroll:true})
  }
  get('help').onclick = () => get('guide').showModal()
  edges.onchange = refresh
  for (const slider of [size,tolerance]) {
    function update() {
      slider.style.setProperty('--at',100*(slider.value-slider.min)/(slider.max-slider.min)+'%')
      slider.nextElementSibling.value = slider.value + (slider === size ? '%' : '°')
    }
    update()
    slider.oninput = () => {
      update()
      if (slider === size) refresh()
      else { check(); paint(piece,displayed) }
    }
  }

  function rotate(axis,angle) {
    // Subdivide fast swipes for matching, but draw just once per event.
    const steps = Math.ceil(angle/(+tolerance.value*rad))
    const step = turn(axis,angle/steps)
    for (let i=0; i<steps; i++) {
      raw.premultiply(step).normalize()
      check()
    }
    paint(piece,displayed)
  }
  piece.onpointerdown = e => {
    if (pointer || e.button !== 0) return
    piece.setPointerCapture(e.pointerId)
    pointer = {id:e.pointerId,x:e.clientX,y:e.clientY}
    raw = displayed.clone()
  }
  piece.onpointermove = e => {
    if (pointer?.id !== e.pointerId) return
    const box = piece.getBoundingClientRect()
    const radius = Math.min(box.width,box.height)*0.39*size.value/100
    const dx = e.clientX-pointer.x, dy = e.clientY-pointer.y
    const x = (pointer.x+dx/2-box.left-box.width/2)/radius
    const y = (pointer.y+dy/2-box.top-box.height/2)/radius
    pointer.x = e.clientX
    pointer.y = e.clientY
    // A virtual trackball: tangential motion at the rim rolls about Z.
    const r = Math.hypot(x,y)
    const tilt = Math.sqrt(Math.max(0,1-r*r))
    const radial = r ? (1-tilt)*(x*dx+y*dy)/(r*r) : 0
    const axis = new V(dy*tilt+y*radial,dx*tilt+x*radial,(dx*y-dy*x)/Math.max(1,r*r))
    const angle = axis.length()/radius
    if (!angle) return
    rotate(axis.normalize(),angle)
  }
  piece.onlostpointercapture = e => {
    if (pointer?.id === e.pointerId) pointer = null
  }
  const keys = {
    ArrowUp:[-1,0,0],ArrowDown:[1,0,0],ArrowLeft:[0,-1,0],ArrowRight:[0,1,0],
    q:[0,0,1],e:[0,0,-1]
  }
  piece.onkeydown = event => {
    const axis = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key]
    if (!axis || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    rotate(new V(...axis), (event.shiftKey ? 1 : 5)*rad)
  }

  load(3)
  new ResizeObserver(refresh).observe(piece)
})()
