// Run with node --test (no dependencies).
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {runInNewContext} = require('node:vm')
const source = ['../vendor/three.js','../shapes.js']
  .map(file => readFileSync(require.resolve(file), 'utf8')).join('\n')
const {THREE,Shapes} = runInNewContext(source + '\n;({THREE,Shapes})')
const {Quaternion:Q, Vector3:V} = THREE
const {all, nearest, turn, rad} = Shapes
const X = new V(1,0,0), Y = new V(0,1,0)
const close = (a,b) => assert.ok(Math.abs(a-b)<0.0001, a+' ≠ '+b)

// Independently enumerate all proper rotations preserving the vertex set.
// The images of any two non-collinear position vectors determine a rotation,
// so trying every ordered pair is exhaustive, without using the faces.
function enumerate(vertices) {
  const a = vertices[0]
  const b = vertices.find(v => v.clone().cross(a).length()>0.1)
  const rotations = []
  for (const u of vertices) {
    const axis = u.clone().normalize()
    const align = new Q().setFromUnitVectors(a.clone().normalize(),axis)
    const start = b.clone().applyQuaternion(align).projectOnPlane(axis)
    for (const v of vertices) {
      const end = v.clone().projectOnPlane(axis)
      if (end.length()<0.001) continue
      const theta = Math.atan2(start.clone().cross(end).dot(axis),start.dot(end))
      const q = turn(axis,theta).multiply(align)
      if (vertices.every(p => {
        const rotated = p.clone().applyQuaternion(q)
        return vertices.some(w => w.distanceTo(rotated)<1e-5)
      }) && !rotations.some(r => q.angleTo(r)<1e-5)) rotations.push(q)
    }
  }
  return rotations
}

const orders = [12,24,24,60,60, 6,8,10,12,14,16,18,20,null, 3,4,5,6,7,8,9,10,null,null,null,null,null,4]
const target = turn(new V(2,-1,3).normalize(),1.24)
for (const [i,s] of all.entries()) {
  test(s.en, () => {
    if (s.vertices) {
      const [faces,edges,vertices] = s.counts
      assert.equal(faces-edges+vertices,2)
      const symmetries = enumerate(s.vertices)
      assert.equal(symmetries.length,orders[i])
      assert.equal(s.rotations.length,orders[i])
      for (const q of symmetries) {
        const exact = target.clone().multiply(q)
        close(nearest(s,target,exact).angle,0)
        for (const angle of [0.99,1.01,9.99,10.01]) {
          const actual = turn(X,angle*rad).multiply(exact)
          const result = nearest(s,target,actual)
          close(result.angle,angle)
          close(result.rotation.angleTo(exact),0)
        }
      }
    } else {
      const unsigned = ['cylinder','oblate','prolate'].includes(s.kind)
      const sphere = s.kind === 'sphere'
      for (const roll of [0,1.65,Math.PI,5.87]) {
        for (const tilt of [0,1,9.99,10.01,30,60,90,120,179,180]) {
          const actual = target.clone().multiply(turn(X,tilt*rad)).multiply(turn(Y,roll))
          const match = nearest(s,target,actual)
          close(match.angle,sphere ? 0 : unsigned ? Math.min(tilt,180-tilt) : tilt)
          close(nearest(s,target,match.rotation).angle,0)
          close(match.rotation.angleTo(actual)/rad,match.angle)
        }
      }
    }
    for (let j=0;j<50;j++) {
      const {target,start} = Shapes.round(s)
      const angle = nearest(s,target,start).angle
      assert.ok(s.kind==='sphere' ? angle===0 : angle>30)
    }
  })
}

test('All prisms and pyramids use the golden ratio of height to base diameter', () => {
  const phi = (1 + Math.sqrt(5))/2
  for (const s of all.slice(5,23)) {
    if (s.dimensions) {
      const {base,top,r} = s.dimensions
      close((top-base)/(2*r),phi)
    } else {
      const base = s.polygons[0].map(i => s.vertices[i])
      const diameter = Math.max(...base.map(p => p.distanceTo(base[0])))
      close((s.vertices.at(-1).y-base[0].y)/diameter,phi)
    }
  }
})

test('Every rectangular prism face has unequal side lengths', () => {
  const {vertices,polygons} = all.find(s => s.ja === '直方体')
  assert.equal(polygons.length,6)
  for (const [a,b,c] of polygons) {
    assert.notEqual(vertices[a].distanceTo(vertices[b]),vertices[b].distanceTo(vertices[c]))
  }
})
