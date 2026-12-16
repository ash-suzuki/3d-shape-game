(() => {
  const {Vector3: V} = THREE
  const {all, round, nearest, rad, turn} = Shapes
  const get = id => document.getElementById(id)
  const model = get('model'), piece = get('piece'), choose = get('choose')
  const edges = get('edges'), size = get('sizeControl'), tolerance = get('tolerance')
  let shape, target, start, raw, displayed, anchor, pointer
  let cleared = false, score = 0, current = 0

  // Browsers may suspend audio until the first user gesture. A scheduled
  // opening G4 then plays as soon as the context is allowed to resume.
  const Audio = window.AudioContext || window.webkitAudioContext
  let audio
  function sound(done) {
    if (!Audio) return
    try {
      audio ??= new Audio()
      const startAt = audio.currentTime + (done && shape.kind === 'sphere' ? 0.14 : 0)
      const tones = done ? [1318.51,1046.50] : [392]
      tones.forEach((frequency,i) => {
        const osc = audio.createOscillator()
        const gain = audio.createGain()
        const t = startAt + i*0.115
        osc.type = 'sine'
        osc.frequency.value = frequency
        gain.gain.setValueAtTime(0,t)
        gain.gain.linearRampToValueAtTime(0.08,t+0.008)
        gain.gain.exponentialRampToValueAtTime(0.0001,t+0.15)
        osc.connect(gain).connect(audio.destination)
        osc.start(t)
        osc.stop(t+0.16)
      })
    } catch {
      // Sound is optional when the browser disables audio output.
    }
  }
  for (const event of ['pointerdown','pointerup','keydown','click']) {
    document.addEventListener(event, () => {
      if (audio?.state === 'suspended') audio.resume().catch(() => {})
    }, {capture:true})
  }

  function ruby(text,reading) {
    const element = document.createElement('ruby')
    const rt = document.createElement('rt')
    rt.textContent = reading
    element.append(text,rt)
    return element
  }
  function name(label, s) {
    label.replaceChildren(ruby(s.ja,s.kana))
    if (!s.variant) return
    const variant = document.createElement('small')
    if (s.variant.startsWith('ラグビー')) variant.append('ラグビーボール',ruby('型',s.reading))
    else variant.append(ruby(s.variant,s.reading))
    label.append(variant)
  }

  const readings = {
    辺:'へん', 長:'なが', 底面:'ていめん', 一辺:'いっぺん', 高:'たか', 内接円:'ないせつえん',
    半径:'はんけい', 表面積:'ひょうめんせき', 含:'ふく', 赤道半径:'せきどうはんけい',
    極半径:'きょくはんけい', 縦:'たて', 横:'よこ', 曲面:'きょくめん', 曲線:'きょくせん', 数:'かぞ'
  }
  function annotate(text) {
    return text.split(/(\p{Script=Han}+)/u).map(word =>
      readings[word] ? ruby(word,readings[word]) : word)
  }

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
    if (done) {
      get('count').textContent = ++score
      sound(true)
      navigator.vibrate?.(70)
    }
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
    current = index
    name(get('ja'),shape)
    get('zh').textContent = shape.zh
    get('en').textContent = shape.en
    sound(false)
    const data = [...shape.counts,shape.volume,shape.area]
    document.querySelectorAll('td').forEach((cell,i) => cell.textContent = data[i])
    const note = shape.note + (shape.kind ? '　（曲面・曲線も数える）' : '')
    get('note').replaceChildren(...annotate(note))
    ;({target,start} = round(shape))
    mark(false)
    paint(model,target)
    restore()
  }
  const picker = get('picker')
  all.forEach((s,i) => {
    const button = document.createElement('button')
    name(button,s)
    button.onclick = () => {
      picker.close()
      if (i !== current) load(i)
    }
    get('choices').append(button)
  })
  choose.onclick = () => {
    const buttons = get('choices').children
    for (const [i,button] of Array.from(buttons).entries()) {
      button.setAttribute('aria-pressed',String(i === current))
    }
    picker.showModal()
    buttons[current].focus()
  }
  get('restore').onclick = restore
  get('advance').onclick = () => {
    const offset = 1 + Math.floor(Math.random() * (all.length-1))
    load((current + offset) % all.length)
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
    const radius = drawingRadius(box.width,box.height,+size.value)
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
  const resize = new ResizeObserver(refresh)
  resize.observe(piece)
  resize.observe(model)
})()
