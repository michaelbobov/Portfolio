import { SQUASH } from './waves'

export type ReflectionAtlas = {
  canvas: HTMLCanvasElement
  /** Top-left CSS pixel bounds on the water, headline followed by cards. */
  rects: Float32Array
}

type Box = { x: number; y: number; width: number; height: number }

// All locations refer to the undisturbed layout. CSS transforms can move the
// visible card while a font or poster finishes loading and triggers a rebake.
export function layoutBox(node: HTMLElement, root: HTMLElement): Box {
  let x = 0
  let y = 0
  for (let el: HTMLElement | null = node; el && el !== root; el = el.offsetParent as HTMLElement | null) {
    x += el.offsetLeft
    y += el.offsetTop
    const parent = el.offsetParent as HTMLElement | null
    if (parent && parent !== root) {
      x += parent.clientLeft
      y += parent.clientTop
    }
  }
  return { x, y, width: node.offsetWidth, height: node.offsetHeight }
}

export function paintText(ctx: CanvasRenderingContext2D, node: HTMLElement, root: HTMLElement, centered = false) {
  const style = getComputedStyle(node)
  const box = layoutBox(node, root)
  const text = node.textContent || ''
  const size = parseFloat(style.fontSize)
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
  ctx.wordSpacing = style.wordSpacing === 'normal' ? '0px' : style.wordSpacing
  ctx.textAlign = centered ? 'center' : 'left'
  const metrics = ctx.measureText(text)
  const ascent = metrics.fontBoundingBoxAscent ?? size * .8
  const descent = metrics.fontBoundingBoxDescent ?? size * .2
  ctx.fillStyle = style.color
  ctx.fillText(text, box.x + (centered ? box.width / 2 : 0),
    box.y + (box.height + ascent - descent) / 2)
}

function paintCard(ctx: CanvasRenderingContext2D, tile: HTMLElement, root: HTMLElement, box: Box) {
  ctx.beginPath()
  ctx.roundRect(box.x + .5, box.y + .5, box.width - 1, box.height - 1,
    parseFloat(getComputedStyle(tile).borderRadius) || 24)
  ctx.clip()
  ctx.fillStyle = 'rgba(236,240,245,.78)'
  ctx.fillRect(box.x, box.y, box.width, box.height)
  ctx.strokeStyle = 'rgba(255,255,255,.95)'
  ctx.lineWidth = 2
  ctx.stroke()

  // The device sits inside the glass at its natural proportions.
  const img = tile.querySelector('img')
  if (img?.complete && img.naturalWidth && img.parentElement) {
    const frame = layoutBox(img.parentElement, root)
    const scale = Math.min(frame.width / img.naturalWidth, frame.height / img.naturalHeight)
    const w = img.naturalWidth * scale
    const h = img.naturalHeight * scale
    ctx.drawImage(img, frame.x + (frame.width - w) / 2, frame.y + (frame.height - h) / 2, w, h)
  }
  // The caption: number, name and category.
  tile.querySelector('h2')?.parentElement?.querySelectorAll<HTMLElement>(':scope > *').forEach(node => paintText(ctx, node, root))
}

export function bakeReflections(root: HTMLElement): ReflectionAtlas {
  // Fixed slots keep all four reflections in a single small upload. The GPU
  // looks up a position within each slot after applying the local water slope.
  const canvas = document.createElement('canvas')
  const band = 96
  canvas.width = 768
  canvas.height = band * 4
  const rects = new Float32Array(16)
  const ctx = canvas.getContext('2d')
  if (!ctx) return { canvas, rects }
  const surfaces = [root.querySelector<HTMLElement>('h1'), ...Array.from(root.querySelectorAll<HTMLElement>('.project > a'))]
  surfaces.forEach((el, i) => {
    if (!el || i >= 4) return
    const box = layoutBox(el, root)
    if (!box.width || !box.height) return
    rects.set([box.x, box.y + box.height + 2, box.width, box.height * SQUASH], i * 4)
    const y = i * band
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, y, canvas.width, band)
    ctx.clip()
    ctx.save()
    ctx.translate(0, y + band)
    ctx.scale(canvas.width / box.width, -band / box.height)
    ctx.translate(-box.x, -box.y)
    if (i === 0) {
      el.querySelectorAll<HTMLElement>('.line').forEach(line => paintText(ctx, line, root, true))
    } else {
      paintCard(ctx, el, root, box)
    }
    ctx.restore()
    const fade = ctx.createLinearGradient(0, y, 0, y + band)
    // Strongest right at the water line, gone by about half the height.
    fade.addColorStop(0, i === 0 ? 'rgba(0,0,0,.3)' : 'rgba(0,0,0,.4)')
    fade.addColorStop(.22, i === 0 ? 'rgba(0,0,0,.15)' : 'rgba(0,0,0,.2)')
    fade.addColorStop(.55, 'rgba(0,0,0,.04)')
    fade.addColorStop(1, 'transparent')
    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillStyle = fade
    ctx.fillRect(0, y, canvas.width, band)
    ctx.restore()
  })
  return { canvas, rects }
}
