// Lengths in incident drop radii, time in seconds after first contact.
export const JET_BREAK = .367
export const JET_HEIGHT = 2.12
const SPRAY_RELEASE = .102
const LOBES = 9
const gravity = 36

export const dropRadius = (width: number) => Math.min(25, Math.max(17, width * .024))

export function lip(angle: number) {
  return (.5 + .5 * Math.cos(LOBES * angle + .50 * Math.sin(3 * angle))) ** 3
    * (.78 + .22 * Math.sin(2 * angle + .7))
}

function flight(height: number, up: number, radius: number) {
  return (up + Math.sqrt(up * up + 2 * gravity * (height - radius))) / gravity
}

export function crownSpray() {
  return [0, 2, 3, 5, 7].map((lobe, i) => {
    let angle = lobe * Math.PI * 2 / LOBES
    for (let j = 0; j < 3; j++) angle = (lobe * Math.PI * 2 - .5 * Math.sin(3 * angle)) / LOBES
    const at = SPRAY_RELEASE + .008 * i
    const fullness = Math.min(1, at / .125)
    const wall = fullness * fullness * (3 - 2 * fullness)
    const finger = .44 * wall * lip(angle)
    const distance = 1.02 * (.23 + 1.37 * Math.sqrt(at / .21)) + .33 * finger
    const radius = .061 + .028 * Math.cos(i * 1.78)
    const height = .69 * wall + finger + radius
    const up = 2.4 + .7 * Math.sin(i * 2.1)
    return { at, x: distance * Math.cos(angle), z: distance * Math.sin(angle), height,
      vx: 2.8 * Math.cos(angle), vz: 2.8 * Math.sin(angle), up, radius, duration: flight(height, up, radius), landed: false }
  })
}
export function jetDrop() {
  const height = JET_HEIGHT - .115, radius = .14, up = 1.85
  return { at: JET_BREAK, x: .048 * height * height, z: 0, height, vx: .23, vz: 0, up,
    radius, duration: flight(height, up, radius), landed: false }
}
export const altitude = (height: number, up: number, t: number) => height + up * t - .5 * gravity * t * t
