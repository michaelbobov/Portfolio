export type Area = { left: number; right: number; top: number; bottom: number; length: number }
export const JOINTS = 29
const ROWS = 9
export const VERTICES = JOINTS * ROWS
export type FishPose = {
  x: number
  y: number
  heading: number
  opacity: number
  noseLift: number
  /** 0 at its usual depth, 1 gone down toward the floor. */
  sink: number
  mesh: Float32Array
  wake: [number, number, number, number]
}

export function koiStrip() {
  const uv = new Float32Array(VERTICES * 2)
  const index: number[] = []
  for (let i = 0; i < JOINTS; i++)
    for (let j = 0; j < ROWS; j++) {
      const v = i * ROWS + j
      uv[2 * v] = i / (JOINTS - 1)
      uv[2 * v + 1] = 1 - j / (ROWS - 1)
      if (i + 1 < JOINTS && j + 1 < ROWS) index.push(v, v + 1, v + ROWS, v + 1, v + ROWS + 1, v + ROWS)
    }
  return { uv, index }
}

export type Point = { x: number; y: number }
type Knot = Point & { a: number; d: number }
export type Habitat = {
  home: Area
  roam: Area
  /** Where it may swim: the whole pond, a little past its edges, under the words and cards. */
  safe: (x: number, y: number) => boolean
  /** Where it may stop or turn round: open water, clear of the words. */
  open: (x: number, y: number) => boolean
  rims: Point[]
}
const tau = Math.PI * 2
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const wrap = (a: number) => ((a % tau) + tau) % tau

// A destination is usable only if the nose can bank away from it afterwards.
function canTurnAway(p: Knot, radius: number, safe: Habitat['safe']) {
  return [-1, 1].some((sign) => {
    for (let k = 1; k <= 12; k++) {
      const a = p.a + (sign * Math.PI * k) / 12
      const x = p.x + sign * radius * (Math.sin(a) - Math.sin(p.a))
      const y = p.y - sign * radius * (Math.cos(a) - Math.cos(p.a))
      if (!safe(x, y)) return false
    }
    return true
  })
}

// A tangent from a turning circle to the destination gives a C1 continuous
// path with a minimum turning radius. Check both banks before choosing one.
function passage(from: Knot, goal: Point, radius: number, safe: Habitat['safe']) {
  let best: Knot[] = []
  for (const sign of [-1, 1]) {
    const cx = from.x - sign * radius * Math.sin(from.a),
      cy = from.y + sign * radius * Math.cos(from.a)
    const dx = goal.x - cx,
      dy = goal.y - cy,
      d = Math.hypot(dx, dy)
    if (d <= radius) continue
    const theta = Math.atan2(dy, dx) - sign * Math.acos(radius / d)
    const angle = wrap(sign * (theta - (from.a - (sign * Math.PI) / 2)))
    const arc = angle * radius,
      line = Math.sqrt(d * d - radius * radius),
      total = arc + line
    if (best.length && total >= best[best.length - 1].d - from.d) continue
    const path: Knot[] = []
    const steps = Math.ceil(total / 6)
    for (let i = 1; i <= steps; i++) {
      const along = (total * i) / steps,
        a = from.a + (sign * Math.min(along, arc)) / radius
      const tail = Math.max(0, along - arc)
      const x = cx + sign * radius * Math.sin(a) + Math.cos(a) * tail
      const y = cy - sign * radius * Math.cos(a) + Math.sin(a) * tail
      if (!safe(x, y)) {
        path.length = 0
        break
      }
      path.push({ x, y, a, d: from.d + along })
    }
    if (path.length && canTurnAway(path[path.length - 1], radius, safe)) best = path
  }
  return best
}

export class Swimmer {
  readonly pose: FishPose = {
    x: 0,
    y: 0,
    heading: 0,
    opacity: 0,
    noseLift: 0,
    sink: 0,
    mesh: new Float32Array(VERTICES * 3),
    wake: [0, 0, 0, 0],
  }
  private head!: Knot
  private history: Knot[] = []
  private path: Knot[] = []
  private index = 0
  private mode: 'roam' | 'cursor' | 'card' | 'lure' | 'dive' = 'roam'
  private sinkGoal = 0
  private hold = 0
  private nextCard = 25 + Math.random() * 20
  private cursor: Point | null = null
  private inspectAt = Infinity
  private nextCuriosity = 0
  private nextRoam = 0
  private speed = 30
  private age = 0
  private phase = 0
  private beat = 0
  private boost = 0
  private burstEnd = 1
  private nextBurst = 4
  private destination: Point | null = null
  /** How long it has gone without a route while roaming. */
  private stranded = 0
  constructor(
    private habitat: Habitat,
    private kiss: (p: Point) => void,
  ) {
    this.setHabitat(habitat)
  }
  setHabitat(h: Habitat) {
    this.habitat = h
    const a = h.home,
      l = a.length
    const tall = a.bottom - a.top > a.right - a.left
    const heading = tall ? Math.PI * 0.54 : -0.06
    this.head = {
      x: (a.left + a.right) / 2 + (tall ? 0 : l * 0.35),
      y: (a.top + a.bottom) / 2,
      a: heading,
      d: 0,
    }
    this.history = []
    for (let k = 48; k >= 1; k--) {
      const d = (-k * l) / 46
      this.history.push({
        x: this.head.x + d * Math.cos(heading),
        y: this.head.y + d * Math.sin(heading),
        a: heading,
        d,
      })
    }
    this.history.push({ ...this.head })
    this.leave()
    this.skin()
  }
  point(p: Point | null) {
    if (p && this.cursor && distance(p, this.cursor) < 7) return
    if (this.mode === 'cursor' && (!p || !this.destination || distance(p, this.destination) > 18))
      this.leave()
    this.cursor = p
    this.inspectAt = p ? this.age + 1.5 : Infinity
  }
  /** Someone is about to go down: it turns and comes to wait near where they pointed. */
  lure(p: Point | null) {
    if (this.mode === 'dive') return
    if (!p) {
      if (this.mode === 'lure') this.leave()
      return
    }
    const goal = this.nearestOpen(p)
    if (goal && distance(goal, this.head) > this.habitat.home.length * 0.4) this.aim(goal, 'lure')
  }
  /** It leads the way down: a quick bank toward the point, a few strong beats, and under.
   * Returns where it goes under and how long until it does. */
  dive(toward: Point) {
    const l = this.habitat.home.length
    const from = this.head
    const want = Math.atan2(toward.y - from.y, toward.x - from.x)
    const off = Math.atan2(Math.sin(want - from.a), Math.cos(want - from.a))
    const sign = off >= 0 ? 1 : -1
    const radius = l * 0.34
    const turn = Math.min(Math.abs(off), Math.PI * 0.6)
    const ox = from.x - sign * radius * Math.sin(from.a), oy = from.y + sign * radius * Math.cos(from.a)
    const arc = turn * radius, total = arc + l * 2.6
    const path: Knot[] = []
    for (let i = 1, steps = Math.ceil(total / 6); i <= steps; i++) {
      const along = (total * i) / steps
      const a = from.a + (sign * Math.min(along, arc)) / radius
      const tail = Math.max(0, along - arc)
      path.push({ x: ox + sign * radius * Math.sin(a) + Math.cos(a) * tail,
        y: oy - sign * radius * Math.cos(a) + Math.sin(a) * tail, a, d: from.d + along })
    }
    this.path = path
    this.index = 0
    this.mode = 'dive'
    this.hold = 0
    this.destination = null
    this.boost = 1
    this.burstEnd = this.age + 3
    this.speed = Math.max(this.speed, l * 0.5)
    this.sinkGoal = 1
    const under = path[Math.min(path.length - 1, Math.round(path.length * 0.42))]
    return { at: { x: under.x, y: under.y }, delay: 0.42 }
  }
  /** Back up from the deep: it rises where it went down and swims on. */
  rise() {
    this.sinkGoal = 0
    this.leave()
  }
  private nearestOpen(p: Point) {
    const { home, open } = this.habitat
    const cx = (home.left + home.right) / 2, cy = (home.top + home.bottom) / 2
    for (let k = 0; k <= 20; k++) {
      const f = k / 20, x = p.x + (cx - p.x) * f, y = p.y + (cy - p.y) * f
      if (open(x, y)) return { x, y }
    }
    return null
  }
  splash(x: number, y: number) {
    if (this.mode === 'dive') return
    if (Math.hypot(this.head.x - x, this.head.y - y) > this.habitat.home.length * 1.3) return
    this.leave()
    this.boost = 1
    this.burstEnd = this.age + 0.85
  }
  private leave() {
    this.path = []
    this.index = 0
    this.mode = 'roam'
    this.hold = 0
    this.destination = null
    this.nextRoam = 0
  }
  private aim(goal: Point, mode: typeof this.mode) {
    const { home, safe, open } = this.habitat
    if (!open(goal.x, goal.y)) return false
    const route = passage(this.head, goal, home.length * 0.32, safe)
    if (!route.length) return false
    this.path = route
    this.index = 0
    this.mode = mode
    this.hold = 0
    this.destination = goal
    return true
  }
  step(dt: number) {
    this.age += dt
    const { roam, home, rims } = this.habitat
    if (this.age >= this.inspectAt) {
      this.inspectAt = Infinity
      if (
        this.cursor &&
        this.age >= this.nextCuriosity &&
        this.mode === 'roam' &&
        distance(this.cursor, this.head) < home.length * 3.2 &&
        Math.random() < 0.64 &&
        this.aim(this.cursor, 'cursor')
      )
        this.nextCuriosity = this.age + 18 + Math.random() * 12
    }
    if (this.age >= this.nextCard && this.mode === 'roam') {
      const options = rims.slice().sort((a, b) => distance(this.head, a) - distance(this.head, b))
      if (Math.random() < 0.5 && options.length > 1) [options[0], options[1]] = [options[1], options[0]]
      const found = options.some((p) => this.aim(p, 'card'))
      this.nextCard = this.age + (found ? 25 + Math.random() * 20 : 2.5)
    }
    if (this.hold && this.age >= this.hold) {
      this.leave()
      this.burstEnd = this.age + 0.94
      this.boost = 0.55
    }
    if (this.mode === 'roam' && !this.path.length && this.age >= this.nextRoam) {
      this.nextRoam = this.age + 0.3
      for (let k = 0; k < 18; k++) {
        const bay = Math.random() < 0.3 ? home : roam
        const p = {
          x: bay.left + Math.random() * (bay.right - bay.left),
          y: bay.top + Math.random() * (bay.bottom - bay.top),
        }
        if (distance(p, this.head) > home.length * 0.56 && this.aim(p, 'roam')) break
      }
    }
    // Nose to a wall with no safe route out, it would hang there beating its tail.
    // After a moment it banks round toward open water instead, and roams on from there.
    this.stranded = this.mode === 'roam' && !this.path.length && !this.hold ? this.stranded + dt : 0
    if (this.stranded > 0.4) {
      this.stranded = 0
      this.path = this.escape()
      this.index = 0
    }
    if (this.age >= this.nextBurst) {
      this.burstEnd = this.age + 0.85 + Math.random() * 0.7
      this.nextBurst = this.burstEnd + 2 + Math.random() * 2.4
    }
    const swimming = this.age < this.burstEnd && !this.hold
    this.boost = Math.max(0, this.boost - dt)
    this.beat += ((swimming ? 1 : this.hold ? 0.11 : 0.06) - this.beat) * (1 - Math.exp(-dt * 4))
    const remain = this.path.length ? this.path[this.path.length - 1].d - this.head.d : 0
    const reach = this.mode === 'roam' || this.mode === 'dive' ? 0 : Math.max(0, 1 - remain / (home.length * 0.38))
    this.pose.noseLift += (reach - this.pose.noseLift) * (1 - Math.exp(-dt * 3))
    const cruising = this.mode === 'roam' ? (swimming ? 0.42 : 0.19) : this.mode === 'dive' ? 1.05 : 0.65
    const pace = this.hold
      ? 0
      : Math.min(
          home.length * cruising * (1 + this.boost * (this.mode === 'dive' ? 0.5 : 1.7)),
          this.mode === 'roam' || this.mode === 'dive' ? Infinity : 8 + remain * 1.75,
        )
    this.speed += (pace - this.speed) * (1 - Math.exp(-dt * (this.mode === 'roam' ? 1.3 : 3)))
    // Going under takes a second; coming back up takes a little longer.
    const sinking = this.sinkGoal - this.pose.sink
    if (this.mode !== 'dive' || this.age >= this.burstEnd - 3 + 0.3)
      this.pose.sink += Math.sign(sinking) * Math.min(Math.abs(sinking), dt / (this.sinkGoal ? 1.1 : 1.5))
    if (this.path.length) {
      const d = Math.min(this.head.d + dt * this.speed, this.path[this.path.length - 1].d)
      while (this.index < this.path.length - 1 && this.path[this.index].d < d) this.index++
      const b = this.path[this.index],
        a = this.head
      const f = Math.min(1, (d - a.d) / Math.max(0.00001, b.d - a.d))
      this.head = {
        x: a.x + (b.x - a.x) * f,
        y: a.y + (b.y - a.y) * f,
        a: a.a + Math.atan2(Math.sin(b.a - a.a), Math.cos(b.a - a.a)) * f,
        d,
      }
      if (d - this.history[this.history.length - 1].d > 2.5) this.history.push({ ...this.head })
      while (this.history.length > 2 && this.history[1].d < d - home.length - 8) this.history.shift()
      if (remain < Math.max(0.5, dt * this.speed)) {
        this.path = []
        if (this.mode !== 'roam' && this.mode !== 'dive') {
          this.hold = this.age + (this.mode === 'cursor' ? 2.7 : this.mode === 'lure' ? 4.5 : 1.15)
          this.speed = 0
          this.kiss(this.head)
        }
      }
    }
    this.phase += dt * (2.5 + 7.2 * this.beat)
    this.pose.opacity = Math.min(1, this.age * 0.8)
    this.skin()
  }
  // A tight bank toward the middle of its water, then a short straight run.
  private escape(): Knot[] {
    const { home } = this.habitat
    const from = this.head
    const cx = (home.left + home.right) / 2, cy = (home.top + home.bottom) / 2
    const want = Math.atan2(cy - from.y, cx - from.x)
    const off = Math.atan2(Math.sin(want - from.a), Math.cos(want - from.a))
    const sign = off >= 0 ? 1 : -1
    const radius = home.length * 0.22
    const turn = Math.max(Math.PI / 3, Math.abs(off))
    const ox = from.x - sign * radius * Math.sin(from.a), oy = from.y + sign * radius * Math.cos(from.a)
    const path: Knot[] = []
    const arc = turn * radius, run = home.length * 0.6, total = arc + run
    for (let i = 1, steps = Math.ceil(total / 6); i <= steps; i++) {
      const along = (total * i) / steps
      const a = from.a + (sign * Math.min(along, arc)) / radius
      const tail = Math.max(0, along - arc)
      path.push({
        x: ox + sign * radius * Math.sin(a) + Math.cos(a) * tail,
        y: oy - sign * radius * Math.cos(a) + Math.sin(a) * tail,
        a, d: from.d + along,
      })
    }
    return path
  }
  private skin() {
    const length = this.habitat.home.length
    let index = this.history.length - 1
    for (let i = 0; i < JOINTS; i++) {
      const t = i / (JOINTS - 1),
        at = this.head.d - t * length
      while (index > 0 && this.history[index].d > at) index--
      const lo = this.history[index],
        hi = this.history[index + 1] ?? this.head
      const f = Math.max(0, Math.min(1, (at - lo.d) / Math.max(0.00001, hi.d - lo.d)))
      const x = lo.x + (hi.x - lo.x) * f,
        y = lo.y + (hi.y - lo.y) * f
      const a = lo.a + Math.atan2(Math.sin(hi.a - lo.a), Math.cos(hi.a - lo.a)) * f
      const dx = Math.cos(a),
        dy = Math.sin(a)
      // The beat travels caudally. Its slope rotates the fin with the tailstock.
      const phase = this.phase - 5.6 * t
      const amp = length * 0.085 * this.beat
      const sway = amp * t * t * Math.sin(phase)
      const turn = a - Math.atan((amp / length) * (2 * t * Math.sin(phase) - 5.6 * t * t * Math.cos(phase)))
      const cx = x - dy * sway,
        cy = y + dx * sway
      if (i === 0) Object.assign(this.pose, { x: cx, y: cy, heading: a })
      if (i === JOINTS - 2) this.pose.wake = [cx, cy, turn, this.speed > 8 ? this.beat : 0]
      for (let j = 0; j < ROWS; j++) {
        const side = (2 * j) / (ROWS - 1) - 1
        const finTip = Math.max(0, (Math.abs(side) - 0.42) / 0.58) * Math.exp(-((t - 0.32) ** 2) / 0.007)
        const scull = Math.sin(this.age * 3.7 + side * 0.4) * finTip
        const sideOffset = length * 0.2 * side * (1 + 0.18 * scull)
        const aft = length * 0.052 * scull
        const v = (i * ROWS + j) * 3
        this.pose.mesh[v] = cx - Math.sin(turn) * sideOffset - dx * aft
        this.pose.mesh[v + 1] = 0
        this.pose.mesh[v + 2] = cy + Math.cos(turn) * sideOffset - dy * aft
      }
    }
  }
}
