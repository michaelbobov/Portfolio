export type Area = { left: number; right: number; top: number; bottom: number; length: number }
export const JOINTS = 29
const ROWS = 9
export const VERTICES = JOINTS * ROWS
export type FishPose = {
  x: number; y: number; heading: number; opacity: number
  mesh: Float32Array
  wake: [number, number, number, number]
}

export function koiStrip() {
  const uv = new Float32Array(VERTICES * 2)
  const index: number[] = []
  for (let i = 0; i < JOINTS; i++) for (let j = 0; j < ROWS; j++) {
    const v = i * ROWS + j
    uv[2 * v] = i / (JOINTS - 1)
    uv[2 * v + 1] = 1 - j / (ROWS - 1)
    if (i + 1 < JOINTS && j + 1 < ROWS) index.push(v, v + 1, v + ROWS, v + 1, v + ROWS + 1, v + ROWS)
  }
  return { uv, index }
}

// Distance along two broad turns joined by straight runs. Sampling the head's
// route behind it lets the spine carry a turn all the way through the tail.
export class Swimmer {
  readonly pose: FishPose = { x: 0, y: 0, heading: 0, opacity: 0, mesh: new Float32Array(VERTICES * 3), wake: [0, 0, 0, 0] }
  private distance = 0
  private speed = 25
  private age = 0
  private phase = 0
  private beat = 0
  private burstEnd = 1.25
  private nextBurst = 3.8
  private boost = 0
  private cx = 0
  private cy = 0
  private radius = 0
  private straight = 0
  private vertical = false

  constructor(private area: Area) {
    this.setArea(area)
    this.distance = this.straight * .67 + area.length * .48
    this.skin(false)
  }
  setArea(area: Area) {
    this.area = area
    this.cx = (area.left + area.right) / 2
    this.cy = (area.top + area.bottom) / 2
    const w = (area.right - area.left) / 2, h = (area.bottom - area.top) / 2
    this.vertical = h > w
    this.radius = Math.max(10, Math.min(w, h) - area.length * .17)
    this.straight = Math.max(0, 2 * (Math.max(w, h) - this.radius - area.length * .18))
    this.skin(false)
  }
  splash(x: number, y: number) {
    if (Math.hypot(this.pose.x - x, this.pose.y - y) > 220) return
    this.boost = 1
    this.burstEnd = this.age + .75
  }
  step(dt: number) {
    this.age += dt
    if (this.age >= this.nextBurst) {
      this.burstEnd = this.age + .85 + Math.random() * .7
      this.nextBurst = this.burstEnd + 2 + Math.random() * 2.4
    }
    const swimming = this.age < this.burstEnd
    this.boost = Math.max(0, this.boost - dt)
    this.beat += ((swimming ? 1 : .045) - this.beat) * (1 - Math.exp(-dt * 4))
    const pace = this.area.length * (swimming ? .34 : .115) * (1 + this.boost * 1.7)
    this.speed += (pace - this.speed) * (1 - Math.exp(-dt * (swimming ? 1.45 : .48)))
    this.distance += dt * this.speed
    this.phase += dt * (2.5 + 7.2 * this.beat)
    this.pose.opacity = Math.min(1, this.age * .8)
    this.skin(swimming)
  }
  private skin(swimming: boolean) {
    const length = this.area.length, r = this.radius, run = this.straight, arc = Math.PI * r
    const loop = 2 * (run + arc)
    for (let i = 0; i < JOINTS; i++) {
      const t = i / (JOINTS - 1)
      const d = ((this.distance - t * length) % loop + loop) % loop
      let x: number, y: number, a: number
      if (d < run) { x = d - run / 2; y = -r; a = 0 }
      else if (d < run + arc) {
        a = (d - run) / r
        x = run / 2 + r * Math.sin(a); y = -r * Math.cos(a)
      } else if (d < 2 * run + arc) {
        x = run / 2 - (d - run - arc); y = r; a = Math.PI
      } else {
        a = Math.PI + (d - 2 * run - arc) / r
        x = -run / 2 + r * Math.sin(a); y = -r * Math.cos(a)
      }
      if (this.vertical) { const along = x; x = -y; y = along; a += Math.PI / 2 }
      const dx = Math.cos(a), dy = Math.sin(a)
      // The beat travels caudally. Its slope rotates the fin with the tailstock.
      const phase = this.phase - 5.6 * t
      const amp = length * .085 * this.beat
      const sway = amp * t * t * Math.sin(phase)
      const turn = a - Math.atan(amp / length * (2 * t * Math.sin(phase) - 5.6 * t * t * Math.cos(phase)))
      const cx = this.cx + x - dy * sway, cy = this.cy + y + dx * sway
      if (i === 0) Object.assign(this.pose, { x: cx, y: cy, heading: a })
      if (i === JOINTS - 2) this.pose.wake = [cx, cy, turn, swimming ? this.beat : 0]
      for (let j = 0; j < ROWS; j++) {
        const side = 2 * j / (ROWS - 1) - 1
        const finTip = Math.max(0, (Math.abs(side) - .42) / .58) * Math.exp(-((t - .32) ** 2) / .007)
        const scull = Math.sin(this.age * 3.7 + side * .4) * finTip
        const sideOffset = length * .2 * side * (1 + .18 * scull)
        const aft = length * .052 * scull
        const v = (i * ROWS + j) * 3
        this.pose.mesh[v] = cx - Math.sin(turn) * sideOffset - dx * aft
        this.pose.mesh[v + 1] = 0
        this.pose.mesh[v + 2] = cy + Math.cos(turn) * sideOffset - dy * aft
      }
    }
  }
}
