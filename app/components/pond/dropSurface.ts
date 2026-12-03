import { BufferAttribute, BufferGeometry, DynamicDrawUsage, SphereGeometry } from 'three'
import { JET_BREAK, JET_HEIGHT, lip } from './dropDynamics'

const clamp = (x: number) => Math.min(1, Math.max(0, x))
function smooth(x: number) { const t = clamp(x); return t * t * (3 - 2 * t) }

// Keep the round underside. Only the shoulder and the short liquid bridge morph
// during pinch-off. The free shape is the original sphere.
export function pendant() {
  const shape = new SphereGeometry(1, 80, 56)
  const pos = shape.attributes.position
  const points = pos.clone(), normals = shape.attributes.normal.clone()
  function profile(a: number) {
    const y = Math.cos(a), r = Math.sin(a)
    // Most of the bulb stays spherical. Above the shoulder, capillary thinning
    // leaves a short bridge with a small rounded remnant on its feeding side.
    const neck = smooth((y - .59) / .34)
    const cap = .105 * Math.exp(-((y - .983) ** 2) / .00016) * smooth((1 - y) / .004)
    return [r * (1 - .95 * neck) + cap, y + .52 * smooth((y - .74) / .26)]
  }
  for (let i = 0; i < pos.count; i++) {
    const a = Math.acos(Math.max(-1, Math.min(1, pos.getY(i))))
    const az = Math.atan2(pos.getZ(i), pos.getX(i))
    const [r, y] = profile(a)
    const [r1, y1] = profile(a + .0001), [r0, y0] = profile(a - .0001)
    const nx = y0 - y1, ny = r1 - r0, length = Math.hypot(nx, ny)
    points.setXYZ(i, r * Math.cos(az), y, r * Math.sin(az))
    normals.setXYZ(i, nx * Math.cos(az) / length, ny / length, nx * Math.sin(az) / length)
  }
  shape.morphAttributes.position = [points]
  shape.morphAttributes.normal = [normals]
  return shape
}

const sectors = 96
const subdivisions = 3
// Radius and elevation of a meridian, running down the jet, across the bottom
// of the cavity, up the inside of the sheet and back over its curled lip.
const rings = 16
const rows = (rings - 1) * subdivisions + 1
const tau = 2 * Math.PI
function cubic(a: number, b: number, c: number, d: number, t: number) {
  return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
}

export class ImpactSurface extends BufferGeometry {
  private vertices = new BufferAttribute(new Float32Array(rows * sectors * 3), 3).setUsage(DynamicDrawUsage)
  private profile = new Float32Array(rings * 3)
  private cos = new Float32Array(sectors)
  private sin = new Float32Array(sectors)
  private uneven = new Float32Array(sectors)
  private fingers = new Float32Array(sectors)

  constructor() {
    super()
    const indices: number[] = []
    const rgba = new Float32Array(rows * sectors * 4)
    for (let j = 0; j < sectors; j++) {
      const a = j / sectors * tau
      this.cos[j] = Math.cos(a)
      this.sin[j] = Math.sin(a)
      this.fingers[j] = lip(a)
      this.uneven[j] = .048 * Math.cos(3 * a + .9) + .021 * Math.sin(5 * a - .7)
      for (let i = 0; i < rows; i++) {
        const v = i * sectors + j, next = i * sectors + (j + 1) % sectors
        rgba.set([1, 1, 1, 1 - smooth((i / subdivisions - 11) / 4)], 4 * v)
        if (i < rows - 1) indices.push(v, next, v + sectors, next, next + sectors, v + sectors)
      }
    }
    this.setIndex(indices)
    this.setAttribute('position', this.vertices)
    this.setAttribute('color', new BufferAttribute(rgba, 4))
  }

  update(u: number) {
    const expand = Math.sqrt(clamp(u / .21))
    const radius = .23 + 1.37 * expand + .24 * smooth((u - .21) / .42)
    const wall = smooth(u / .125) * (1 - smooth((u - .14) / .18))
    const depth = .74 * smooth(u / .14) * (1 - smooth((u - .16) / .17))
    const jet = smooth((u - .178) / (JET_BREAK - .178)) * (1 - smooth((u - JET_BREAK) / .25))
    const pinch = smooth((u - JET_BREAK + .075) / .075)
    const shed = smooth((u - JET_BREAK) / .036)
    const tip = jet * (JET_HEIGHT - .25 * shed)
    const wobble = .18 * smooth(u / .09) * (1 - smooth((u - .25) / .20))
    const p = this.profile
    function point(i: number, r: number, y: number, finger = 0) {
      p[i * 3] = r; p[i * 3 + 1] = y; p[i * 3 + 2] = finger
    }
    point(0, 0, tip - depth)
    point(1, .09, tip - .05 * jet - depth)
    point(2, .145 - .055 * shed, tip - .14 * jet - depth)
    point(3, .13 - .09 * pinch * (1 - shed), .81 * tip - depth)
    point(4, Math.min(.195, .40 * radius), .48 * tip - depth)
    point(5, Math.min(.36, .49 * radius), .14 * tip - depth)
    point(6, .57 * radius, -.68 * depth)
    point(7, .78 * radius, -.14 * depth + .16 * wall)
    point(8, .93 * radius, .56 * wall, .12 * wall)
    point(9, 1.02 * radius, .69 * wall, .44 * wall)
    point(10, 1.07 * radius, .60 * wall, .35 * wall)
    point(11, 1.02 * radius + .10, .23 * wall, .08 * wall)
    point(12, 1.16 * radius + .10, .05 * wall)
    point(13, 1.37 * radius, -.04 * wall)
    point(14, 1.55 * radius, .025 * wall)
    point(15, 1.72 * radius, 0)
    for (let i = 0; i < rows; i++) {
      const idx = Math.min(rings - 2, Math.floor(i / subdivisions))
      const t = i / subdivisions - idx
      const a = 3 * Math.max(0, idx - 1), b = 3 * idx, c = b + 3, d = Math.min(p.length - 3, c + 3)
      const r = cubic(p[a], p[b], p[c], p[d], t)
      const y = cubic(p[a+1], p[b+1], p[c+1], p[d+1], t)
      const f = cubic(p[a+2], p[b+2], p[c+2], p[d+2], t)
      for (let j = 0; j < sectors; j++) {
        const finger = f * this.fingers[j]
        const radial = r * (1 + this.uneven[j] * wall) + finger * .33
        this.vertices.setXYZ(i * sectors + j, radial * this.cos[j] + jet * .048 * y * y,
          y + finger + wobble * f * this.sin[j] + f * this.uneven[j], radial * this.sin[j])
      }
    }
    this.vertices.needsUpdate = true
    this.computeVertexNormals()
  }
}
