// Distances on the bed are measured in CSS pixels. Orthographic projection keeps
// a wave circular in the pond and elliptical on the screen at every viewport size.
export const SQUASH = 0.58
export const RING_SPEED = 360
export const RING_LIFETIME = 7
export const MAX_RINGS = 24

export function waveHeight(distance: number, age: number, strength: number) {
  if (age < 0 || age > RING_LIFETIME) return 0
  const front = distance - age * RING_SPEED
  const width = 18 + 16 * age
  if (Math.abs(front) > 4 * width) return 0
  const envelope = Math.exp(-0.5 * (front / width) ** 2 - 0.43 * age)
  return 8.5 * strength * Math.cos(front * 0.078) * envelope / Math.sqrt(1 + distance / 160)
}
