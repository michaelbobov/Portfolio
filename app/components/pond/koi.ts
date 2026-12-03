// A dorsal study in body coordinates. X runs from snout to tail; paired fins
// share a root on either flank. The swimmer articulates the transparent fin tips.
// Given the photograph of the body (seen from above, snout at the left), the
// painted fins and tail sit under it and the photograph is the koi itself.
export function paintKoi(photo?: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 256
  const c = canvas.getContext('2d')!
  c.translate(0, 128)

  function fin(root: number, tip: number, reach: number, side: number) {
    c.save()
    c.translate(root, 0)
    c.scale(1, side)
    const fan = new Path2D()
    fan.moveTo(0, 27)
    fan.bezierCurveTo(2, reach * .72, tip * .55, reach + 9, tip * .89, reach)
    fan.bezierCurveTo(tip * 1.19, reach - 6, tip * .87, reach * .59, tip * .44, 23)
    fan.closePath()
    c.clip(fan)
    const veil = c.createLinearGradient(0, 23, tip, reach)
    veil.addColorStop(0, '#a7afb0')
    veil.addColorStop(.55, 'rgba(213,211,202,.85)')
    veil.addColorStop(1, 'rgba(163,172,172,.51)')
    c.fillStyle = veil
    c.fillRect(-3, 0, tip * 1.3, reach + 12)
    for (let i = 1; i < 11; i++) {
      const t = i / 11
      c.beginPath()
      c.moveTo(t * 14, 26)
      c.quadraticCurveTo(tip * .34, 40 + (1 - t) * 28, tip * (.48 + .64 * t), reach + 7 - 46 * t * t)
      c.lineWidth = 1.9
      c.strokeStyle = 'rgba(252,248,228,.56)'
      c.stroke()
    }
    c.restore()
  }
  for (const side of [-1, 1]) {
    fin(159, 88, 108, side)
    fin(316, 58, 65, side)
  }

  const tail = new Path2D('M 470 -13 C 515 -16 549 -32 612 -56 C 626 -60 626 -48 618 -36 Q 611 -25 609 -18 Q 606 -9 596 -2 Q 600 9 607 16 C 612 28 625 39 622 47 C 613 59 576 39 552 34 Q 507 15 470 14 Z')
  c.save()
  c.clip(tail)
  const silk = c.createLinearGradient(475, 0, 625, 0)
  silk.addColorStop(0, '#a3a7a6')
  silk.addColorStop(.48, 'rgba(216,216,202,.83)')
  silk.addColorStop(1, 'rgba(156,171,176,.45)')
  c.fillStyle = silk
  c.fillRect(467, -65, 166, 130)
  for (let i = -11; i <= 11; i++) {
    const f = i / 11
    c.beginPath()
    c.moveTo(476, 7 * f)
    c.bezierCurveTo(534, 13 * f, 568, 28 * f, 631, 56 * f)
    c.lineWidth = 1.6
    c.strokeStyle = 'rgba(255,252,235,.64)'
    c.stroke()
  }
  c.restore()

  if (photo) {
    c.drawImage(photo, 0, -128, 640, 256)
    return canvas
  }

  const body = new Path2D()
  body.moveTo(12, 0)
  body.bezierCurveTo(12, -17, 31, -28, 57, -37)
  body.bezierCurveTo(96, -51, 145, -62, 211, -60)
  body.bezierCurveTo(318, -57, 388, -30, 458, -17)
  body.bezierCurveTo(483, -13, 505, -14, 517, -9)
  body.quadraticCurveTo(528, 0, 517, 9)
  body.bezierCurveTo(505, 14, 483, 13, 458, 17)
  body.bezierCurveTo(388, 30, 318, 57, 211, 60)
  body.bezierCurveTo(145, 62, 96, 51, 57, 37)
  body.bezierCurveTo(31, 28, 12, 17, 12, 0)
  c.save()
  c.clip(body)
  const pearl = c.createLinearGradient(0, -61, 0, 61)
  pearl.addColorStop(0, '#aab0af')
  pearl.addColorStop(.19, '#e3e3d8')
  pearl.addColorStop(.38, '#faf7e9')
  pearl.addColorStop(.63, '#eae9dd')
  pearl.addColorStop(.83, '#c4c8c1')
  pearl.addColorStop(1, '#929e9f')
  c.fillStyle = pearl
  c.fillRect(0, -64, 528, 128)

  const pigment = c.createLinearGradient(0, -53, 12, 56)
  pigment.addColorStop(0, '#af4933')
  pigment.addColorStop(.28, '#ee6940')
  pigment.addColorStop(.54, '#db4b31')
  pigment.addColorStop(1, '#a23e30')
  c.fillStyle = pigment
  c.save()
  c.filter = 'blur(2.3px)'
  for (const patch of [
    'M36 -12 C42 -29 69 -34 79 -28 C99 -24 92 -7 89 0 C82 9 86 22 72 27 C51 32 53 15 45 14 Q29 11 36 -12Z',
    'M121 -53 C147 -55 151 -26 174 -31 C205 -44 238 -34 230 -12 C223 3 206 -1 200 15 C190 34 167 41 150 28 C135 14 145 5 126 1 C106 -4 101 -39 121 -53Z',
    'M265 -49 C288 -53 309 -42 316 -26 C322 -10 355 -18 357 1 C355 21 333 19 321 31 C302 45 283 36 283 19 C280 1 246 5 248 -18 Q248 -39 265 -49Z',
    'M394 -24 C406 -27 413 -18 426 -17 C450 -18 455 -4 440 7 C433 10 428 22 412 18 C401 16 404 6 394 4 Q377 -10 394 -24Z',
  ]) c.fill(new Path2D(patch))
  c.restore()

  // Light wraps around the shoulders and the narrower tailstock. This pass
  // shades white skin and red pigment together. It runs once at texture bake.
  const pigmentPixels = c.getImageData(0, 0, canvas.width, canvas.height)
  const skin = pigmentPixels.data
  const girths = [[12, 7], [28, 24], [57, 37], [107, 53], [155, 59], [211, 60], [275, 56],
    [328, 46], [403, 27], [458, 17], [490, 13], [516, 9], [529, 3]]
  for (let segment = 1; segment < girths.length; segment++) {
    const [start, wa] = girths[segment - 1], [end, wb] = girths[segment]
    for (let x = start; x < end; x++) {
      const w = wa + (wb - wa) * (x - start) / (end - start)
      for (let y = -Math.ceil(w); y <= w; y++) {
        const t = Math.max(-1, Math.min(1, y / w))
        const normal = Math.sqrt(1 - t * t)
        const light = .78 + .23 * normal - .065 * t
        const fleck = Math.sin(x * .083 + Math.sin(y * .13)) * Math.cos(y * .19 + x * .07)
        const sheen = 24 * Math.exp(-((t + .34) ** 2) / .045) * (.74 + .26 * Math.sin(x * .032))
        const pixel = 4 * ((128 + y) * canvas.width + x)
        for (let ch = 0; ch < 3; ch++) {
          const value = skin[pixel + ch]
          skin[pixel + ch] = value * light + sheen * (1 - value / 350) + fleck * 3.8
        }
      }
    }
  }
  c.putImageData(pigmentPixels, 0, 0)

  // Curved overlapping scale margins follow the taper and disappear at the head.
  for (let col = 0; col < 51; col++) {
    const x = 111 + col * 7.6
    for (let row = -7; row <= 7; row++) {
      const y = (row + (col % 2) * .5) * 8
      c.beginPath()
      c.moveTo(x, y - 4)
      c.quadraticCurveTo(x + 5.6, y, x, y + 4)
      const shimmer = .05 + .09 * (.5 + .5 * Math.cos(col * 1.8 + row * 2.3))
      c.strokeStyle = 'rgba(255,251,231,' + shimmer + ')'
      c.lineWidth = 1.4
      c.stroke()
    }
  }
  // A narrow folded dorsal fin, its membrane visible along one side of the spine.
  const ridge = new Path2D('M192 0 Q216 -6 232 -7 C266 -5 300 -2 350 0 Q357 2 342 3 Q250 4 192 0Z')
  c.fillStyle = 'rgba(120,119,106,.28)'
  c.fill(ridge)
  c.strokeStyle = 'rgba(255,246,221,.63)'
  c.lineWidth = 2
  c.stroke(new Path2D('M191 -1 Q213 -6 232 -7 Q266 -5 345 0'))
  for (const side of [-1, 1]) {
    c.save()
    c.scale(1, side)
    // Subtle operculum and nostrils distinguish the head from the first saddle.
    c.strokeStyle = 'rgba(125,116,99,.32)'
    c.lineWidth = 1.8
    c.stroke(new Path2D('M89 13 C101 24 102 38 89 47'))
    c.strokeStyle = 'rgba(255,250,228,.63)'
    c.stroke(new Path2D('M92 14 Q110 37 93 46'))
    c.fillStyle = '#817c6e'
    c.beginPath()
    c.ellipse(32, 16, 2.1, 1.3, .4, 0, 2 * Math.PI)
    c.fill()
    c.restore()
  }
  c.restore()

  for (const side of [-1, 1]) {
    c.save()
    c.scale(1, side)
    c.beginPath()
    c.ellipse(57, 33.6, 7, 4.3, .23, 0, Math.PI * 2)
    c.fillStyle = '#9e9985'
    c.fill()
    c.beginPath()
    c.ellipse(55, 34, 4.3, 3, .24, 0, Math.PI * 2)
    c.fillStyle = '#313c40'
    c.fill()
    c.fillStyle = '#e9e5d6'
    c.fillRect(53, 32, 2, 1.6)
    c.restore()
  }
  return canvas
}
