import type { Group } from 'three'

type Obstacle = { group: Group; width: number; depth: number; yaw: number; solid: boolean }

const clamp = (x: number) => Math.max(0, Math.min(1, x))

// The finite-difference solver handles impacts and reflections. This texture
// supplies their height and normals plus the meniscus to the water mesh.
// The mesh also carries the slow swell and single travelling crests.
export class SurfaceField {
  readonly pixels: Uint8Array<ArrayBuffer>
  private height: Float32Array
  private wall: Float32Array
  private transmission: Float32Array
  private owner: Uint8Array
  private dx: number
  private dz: number

  constructor(private nx: number, private nz: number, private domain: number[]) {
    const count = nx * nz
    this.pixels = new Uint8Array(count * 4)
    this.height = new Float32Array(count)
    this.wall = new Float32Array(count)
    this.transmission = new Float32Array(count)
    this.owner = new Uint8Array(count)
    this.dx = (domain[2] - domain[0]) / (nx - 1)
    this.dz = (domain[3] - domain[1]) / (nz - 1)
  }

  prepare(cards: Obstacle[]) {
    const shapes = cards.map(c => ({ x: c.group.position.x, z: c.group.position.z, w: c.width / 2, d: c.depth / 2,
      cos: Math.cos(c.yaw), sin: Math.sin(c.yaw), radius: Math.min(25, c.width * .07) }))
    for (let iz = 0; iz < this.nz; iz++) for (let ix = 0; ix < this.nx; ix++) {
      const i = iz * this.nx + ix, x = this.domain[0] + ix * this.dx, z = this.domain[1] + iz * this.dz
      let nearest = Infinity
      shapes.forEach((s, k) => {
        const lx = (x - s.x) * s.cos - (z - s.z) * s.sin
        const lz = (x - s.x) * s.sin + (z - s.z) * s.cos
        const a = Math.abs(lx) - s.w + s.radius, b = Math.abs(lz) - s.d + s.radius
        const corner = Math.hypot(Math.max(0, a), Math.max(0, b))
        const d = corner + Math.min(0, Math.max(a, b)) - s.radius
        if (d >= nearest) return
        nearest = d
        this.owner[i] = k
        this.wall[i] = Math.exp(-Math.max(0, d) / 58)
        this.transmission[i] = clamp(1 + Math.min(d, 0) / 65)
      })
    }
  }

  update(impulses: Float32Array, cards: Obstacle[], still: boolean) {
    const h = this.height, nx = this.nx
    for (let i = 0; i < h.length; i++) {
      const solid = cards[this.owner[i]]?.solid
      const through = solid ? this.transmission[i] : 1
      // At rest the water stands a little up against each rim: the meniscus.
      const rest = still || !solid ? 0 : this.wall[i] * 1.4 * through
      h[i] = Math.min(24, Math.max(-24, rest + impulses[i] * through))
    }
    const px = this.pixels
    for (let z = 0; z < this.nz; z++) for (let x = 0; x < nx; x++) {
      const i = z * nx + x, o = i * 4
      px[o] = Math.round(128 + h[i] * 5)
      const slopeX = (h[z * nx + Math.min(x + 1, nx - 1)] - h[z * nx + Math.max(0, x - 1)]) / (2 * this.dx)
      const slopeZ = (h[Math.min(z + 1, this.nz - 1) * nx + x] - h[Math.max(0, z - 1) * nx + x]) / (2 * this.dz)
      px[o + 1] = Math.round(128 + Math.max(-1, Math.min(1, slopeX)) * 127)
      px[o + 2] = Math.round(128 + Math.max(-1, Math.min(1, slopeZ)) * 127)
      px[o + 3] = 255
    }
  }

  sample(x: number, z: number) {
    const ix = Math.max(0, Math.min(this.nx - 1, Math.round((x - this.domain[0]) / this.dx)))
    const iz = Math.max(0, Math.min(this.nz - 1, Math.round((z - this.domain[1]) / this.dz)))
    return this.height[iz * this.nx + ix]
  }
}
