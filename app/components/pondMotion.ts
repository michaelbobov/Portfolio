import { Lake, bakeTitle, overlay, type CardState } from './pond/lake'
import { Swimmer, type Area } from './pond/swimmer'

// The opening, in seconds. The name is there first, over calm water. Then one
// gentle wave comes in from the left (from the top, where the work is stacked)
// and crosses the whole pond. Each card comes up as the crest reaches it: the
// wave lifts it, tips it and lets it settle. The same front drives the water,
// the reveal and the cards, so they move as one thing.
const WAVE = .4
// How long the crest takes to cross the view.
const CROSS = 1.1
// Time for the last card to settle once the crest has reached it.
const SETTLE = .9
const clamp = (v: number) => Math.max(0, Math.min(1, v))
function ease(t: number, start: number, duration: number) {
  const v = clamp((t - start) / duration)
  return v * v * (3 - 2 * v)
}

export function startPond(stage: HTMLElement, still: boolean) {
  const canvas = stage.querySelector<HTMLCanvasElement>('[data-pond-canvas]')!
  const drop = stage.querySelector<HTMLElement>('[data-pond-drop]')!
  const dropMirror = stage.querySelector<HTMLElement>('[data-pond-mirror]')!
  const shade = stage.querySelector<HTMLElement>('[data-pond-shade]')!
  const header = stage.querySelector<HTMLElement>('.site-header')!
  const landing = stage.querySelector<HTMLElement>('.landing')!
  const title = stage.querySelector<HTMLElement>('.opening h1')!
  const lines = Array.from(title.querySelectorAll<HTMLElement>('.line'))
  const overline = stage.querySelector<HTMLElement>('.overline')!
  const lede = stage.querySelector<HTMLElement>('.lede')!
  const cards = Array.from(stage.querySelectorAll<HTMLElement>('.project'))
  const tiles = cards.map(el => el.querySelector('a')!)
  const lake = new Lake(canvas)
  const events = new AbortController()
  const { signal } = events
  const passive = { passive: true, signal }
  // Each card's arrival: when it comes up through the water, and whether a pointer rests on it.
  const bodies = cards.map(() => ({ entered: Infinity, broke: false, held: false, due: Infinity }))
  const states: CardState[] = cards.map(() => ({ alpha: 0, lift: 0, held: false }))
  const seen = cards.map(() => false)
  let bounds: {x: number; y: number; w: number; h: number}[] = []
  let raf = 0
  let timer = 0
  let layoutDirty = true
  let visible = true
  let origin = performance.now()
  let pausedAt: number | null = null
  let previous = 0
  let nextAmbient = Infinity
  let end = WAVE + CROSS + SETTLE
  let wordBoxes: DOMRect[] = []
  let opening = !still && stage.dataset.intro === 'preparing'
  let waitingForFirstPaint = opening
  let waveSent = false
  // The drop from the earlier opening stays in the page, out of sight.
  for (const el of [drop, dropMirror, shade]) el.style.opacity = '0'
  let fish: Swimmer | null = null
  let area: Area = {left: 0, right: 0, top: 0, bottom: 0, length: 0}
  // The same water in world units on the plane, where the koi swims.
  let world: Area = area
  let tileAt: {x: number; y: number; w: number; h: number}[] = []
  let row = true
  let width = 0, height = 0, ax = 0, ay = 0, vh = 0
  let reflecting = false
  let stopped = false
  let pendingClickSkip = false

  const time = () => ((pausedAt ?? performance.now()) - origin) / 1000
  function wake() {
    clearTimeout(timer)
    if (!stopped && !raf && visible && !document.hidden) raf = requestAnimationFrame(frame)
  }

  function measure() {
    landing.style.transform = ''
    const rect = stage.getBoundingClientRect()
    const ink = title.getBoundingClientRect()
    const centerX = ink.left + ink.width / 2 - rect.left
    const centerY = ink.top + ink.height * .54 - rect.top
    if (width !== rect.width || height !== rect.height || ax !== centerX || ay !== centerY) {
      width = rect.width
      height = rect.height
      ax = centerX
      ay = centerY
      lake.resize(width, height, ax, ay)
    }
    vh = Math.min(height, innerHeight)
    tileAt = tiles.map(el => {
      let x = 0, y = 0
      for (let n: HTMLElement | null = el; n && n !== stage; n = n.offsetParent as HTMLElement | null) { x += n.offsetLeft; y += n.offsetTop }
      return {x, y, w: el.offsetWidth, h: el.offsetHeight}
    })
    bounds = cards.map((el, i) => {
      const r = el.getBoundingClientRect()
      seen[i] ||= r.top < innerHeight && r.bottom > 0
      return {x: r.left - rect.left, y: r.top - rect.top, w: r.width, h: r.height}
    })
    // The koi's water: below the header and above the work, around the words.
    const words = [overline, title, lede].map(el => el.getBoundingClientRect())
    const wide = width > 760
    const below = header.getBoundingClientRect().bottom - rect.top
    const rightOfWords = Math.max(...words.map(r => r.right)) - rect.left
    const beside = wide && width - rightOfWords > 225
    const textBottom = words[2].bottom - rect.top
    area = {
      left: beside ? rightOfWords + 15 : 12, right: width - 14,
      top: beside ? below + 17 : textBottom + 7,
      bottom: beside ? bounds[0].y - 40 : Math.max(textBottom + 55, bounds[0].y - 17),
      length: beside ? Math.min(208, width * .152) : Math.min(116, width * .27),
    }
    wordBoxes = [...words, header.getBoundingClientRect()].map(r =>
      new DOMRect(r.left - rect.left, r.top - rect.top, r.width, r.height))
    world = lake.worldArea(area)
    fish?.setArea(world)
    // Side by side on wide screens, turned a little toward the middle; stacked on phones.
    row = bounds.length > 1 && Math.abs(bounds[0].y - bounds[1].y) < 4
    tiles.forEach(el => el.style.removeProperty('transform'))
    lake.setCards(tiles, stage, row)
    const name = bakeTitle(title, stage)
    lake.setTitle(name.canvas, name.rect)
    layoutDirty = false
  }
  // A disturbance in the water at a page point. The water does the rest.
  function ring(x: number, y: number, strength: number, _start?: number) {
    if (!still) lake.drop(x, y, strength)
  }
  function place(el: HTMLElement, alpha: number, y = 0, roll = 0, yaw = 0, pitch = 0) {
    el.style.opacity = alpha.toFixed(3)
    const turn = yaw || pitch ? ` perspective(1400px) rotateX(${pitch.toFixed(3)}deg) rotateY(${yaw.toFixed(3)}deg)` : ''
    el.style.transform = y || roll || yaw || pitch ? `translate3d(0,${y.toFixed(2)}px,0) rotate(${roll.toFixed(5)}rad)${turn}` : ''
  }
  // The camera stays put: the pond is seen whole from the first frame.
  lake.setCamera(0, 0, 1)

  function words(t: number) {
    lines.forEach((el, i) => {
      // The name is the first thing there: it settles onto the still water.
      const arrive = opening ? ease(t, .04 * i, .42) : 1
      place(el, arrive, (1 - arrive) * 10)
      if (i === lines.length - 1) lake.setTitleAlpha(arrive)
    })
    const eyebrow = opening ? ease(t, .08, .4) : 1
    place(overline, eyebrow, (1 - eyebrow) * 6)
    const said = opening ? ease(t, .16, .42) : 1
    place(lede, said, (1 - said) * 8)
    // The navigation is there from the start.
    header.style.opacity = ''
  }

  function startFish() {
    if (fish || !visible || document.hidden) return
    // The koi rises into view beside the name as the water stills, and stays.
    fish = new Swimmer(world)
    wake()
  }
  function frame(paintTime?: number) {
    raf = 0
    if (stopped || !visible || document.hidden) return
    if (layoutDirty) measure()
    // Driver compilation and the first compositor upload can take a whole beat.
    // Start the sequence on the paint following that initial underwater frame.
    if (waitingForFirstPaint && paintTime !== undefined) {
      origin = performance.now()
      waitingForFirstPaint = false
      previous = 0
    }
    const t = still ? 0 : time()
    const dt = Math.max(0, t - previous)
    if (opening && t >= WAVE && !waveSent) {
      waveSent = true
      // Across the row from the left edge; down the column where the work is stacked.
      const arrivals = row
        ? lake.sweep(-40, vh * .55, 1, 0, WAVE, (width + 80) / CROSS, 1.5)
        : lake.sweep(width / 2, -40, 0, 1, WAVE, (vh + 80) / CROSS, 1.5)
      arrivals.forEach((at, i) => { bodies[i].due = at })
      const last = Math.max(...arrivals.filter((_, i) => seen[i]), WAVE + CROSS)
      end = Math.min(last, WAVE + CROSS * 1.4) + SETTLE
    }
    if (opening && t >= end) {
      opening = false
      lake.endSweep()
      stage.dataset.intro = 'done'
      nextAmbient = t + 8 + Math.random() * 5
    }
    words(t)
    // The koi comes in behind the wave.
    if (!fish && (still || t >= WAVE + .75)) startFish()
    if (still && fish) fish.pose.opacity = 1
    if (!still) fish?.step(Math.min(dt, .09))
    if (!still && t >= nextAmbient) {
      nextAmbient = t + 10 + Math.random() * 6
      // Sample visible open water, including the spaces between stacked cards.
      const view = stage.getBoundingClientRect()
      const top = Math.max(0, -view.top), bottom = Math.min(height, innerHeight - view.top)
      const rims = tiles.map(el => el.getBoundingClientRect())
      for (let attempt = 0; attempt < 80; attempt++) {
        const x = 17 + Math.random() * (width - 34), y = top + 12 + Math.random() * (bottom - top - 24)
        if (wordBoxes.some(r => x > r.left - 24 && x < r.right + 24 && y > r.top - 24 && y < r.bottom + 24)) continue
        if (rims.some(r => x + view.left > r.left - 12 && x + view.left < r.right + 12 && y + view.top > r.top - 12 && y + view.top < r.bottom + 12)) continue
        lake.travellingRing(x, y, t, .32)
        break
      }
    }
    bodies.forEach((b, i) => {
      if (still) {
        Object.assign(states[i], { alpha: 1, lift: 0, held: false })
        return
      }
      if (b.entered === Infinity && seen[i] && (!opening || t >= b.due)) {
        b.entered = opening ? b.due : t
      }
      const u = Math.max(0, t - b.entered)
      const rise = ease(t, b.entered, .45)
      const c = bounds[i]
      if (rise > .15 && !b.broke) {
        b.broke = true
        // Breaking the surface sends a small ring out from its edges.
        if (opening) ring(c.x + c.w * .5, c.y + c.h * .6, .28)
      }
      // The crest lifts it from under the water; it rides up a little past level and settles.
      const surfacing = 24 * Math.exp(-3.6 * u) * Math.cos(5.4 * u)
      Object.assign(states[i], { alpha: rise, lift: b.entered === Infinity ? -30 : -surfacing, held: b.held })
    })
    const quads = lake.render(t, dt, states, fish ? fish.pose : null, still)
    // Each real link lies exactly over its slab, so pointing, clicking and focus land on it.
    quads.forEach((quad, i) => {
      const box = tileAt[i]
      tiles[i].style.transform = overlay(quad, box.w, box.h, box.x, box.y)
    })
    canvas.hidden = false
    previous = t
    if (!still || reflecting) wake()
  }

  function skip() {
    if (!opening) return false
    const now = time()
    opening = false
    lake.endSweep()
    waitingForFirstPaint = false
    stage.dataset.intro = 'done'
    nextAmbient = now + 8 + Math.random() * 5
    bodies.forEach((b, i) => {
      if (seen[i]) { b.entered = -1; b.broke = true }
    })
    words(time())
    wake()
    return true
  }
  function interaction() { skip(); wake() }
  function suspend() {
    if (!visible || document.hidden) {
      if (pausedAt === null) pausedAt = performance.now()
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      raf = 0
    } else {
      if (pausedAt !== null) origin += performance.now() - pausedAt
      pausedAt = null
      wake()
    }
  }
  function local(e: MouseEvent) {
    const r = stage.getBoundingClientRect()
    return {x: e.clientX - r.left, y: e.clientY - r.top}
  }
  const isWater = (target: EventTarget | null) =>
    target instanceof Element && !target.closest('a,button,dialog,video')
  let trail: {x: number; y: number; at: number} | undefined

  measure()
  if (!opening) bodies.forEach((b, i) => {
    if (seen[i]) { b.entered = -1; b.broke = true }
  })
  stage.dataset.intro = opening ? 'playing' : 'done'
  stage.dataset.pond = 'live'
  stage.dataset.lake = 'live'
  stage.dispatchEvent(new Event('pond:ready'))
  stage.addEventListener('pond:selfie', e => {
    const video = (e as CustomEvent<HTMLVideoElement | null>).detail
    reflecting = !!video
    lake.setSelfie(video)
    // A ring opens the water, and the reflection spreads out with it.
    if (video) ring(ax, ay + vh * .08, .9)
    wake()
  }, {signal})
  origin = performance.now()
  const visibility = new IntersectionObserver(([e]) => { visible = e.isIntersecting; suspend() })
  visibility.observe(stage)
  const entries = new IntersectionObserver(changes => {
    for (const e of changes) if (e.isIntersecting) seen[cards.indexOf(e.target as HTMLElement)] = true
    wake()
  }, {threshold: .05})
  cards.forEach(el => entries.observe(el))
  function invalidate() { if (!stopped) { layoutDirty = true; wake() } }
  const sizes = new ResizeObserver(() => {
    if (stage.clientWidth !== width || stage.clientHeight !== height) invalidate()
  })
  sizes.observe(stage)
  window.addEventListener('resize', invalidate, passive)
  if (document.fonts.status === 'loading') document.fonts.ready.then(invalidate)
  cards.forEach((el,i) => {
    const img = el.querySelector('img')
    if (img && !img.complete) img.addEventListener('load', invalidate, {once:true, signal})
    tiles[i].addEventListener('pointerenter', e => {
      if (!bodies[i].broke || e.pointerType === 'touch') return
      bodies[i].held = true
      wake()
    }, passive)
    tiles[i].addEventListener('pointerleave', () => { bodies[i].held = false; wake() }, passive)
    el.addEventListener('focusin', () => { seen[i] = true; bodies[i].entered = -1; bodies[i].broke = true; interaction() }, {signal})
  })
  stage.addEventListener('pointermove', e => {
    const t = time()
    // Moving the pointer leaves the opening alone; only a drag stirs the water.
    if (opening) return
    // Only a drag stirs the water; passing over it leaves it still.
    if (e.pointerType === 'touch' || !(e.buttons & 1) || !isWater(e.target)) { trail = undefined; return }
    const p = local(e)
    if (!trail) { trail = {...p, at:t}; return }
    const dist = Math.hypot(p.x - trail.x, p.y - trail.y)
    if (dist > 64 && t - trail.at >= .32) {
      ring(p.x, p.y, .08)
      if (!still) lake.travellingRing(p.x, p.y, t, Math.min(.45, .22 + dist * .0004))
      trail = {...p, at:t}
      wake()
    }
  }, passive)
  stage.addEventListener('pointerleave', () => { trail = undefined }, passive)
  window.addEventListener('pointerdown', () => {
    pendingClickSkip = skip()
  }, passive)
  window.addEventListener('click', e => {
    const skipped = skip() || pendingClickSkip
    pendingClickSkip = false
    if (skipped || !stage.contains(e.target as Node) || !isWater(e.target)) return
    const p = local(e)
    if (!still) {
      ring(p.x, p.y, .42)
      lake.travellingRing(p.x, p.y, time(), 1)
    }
    const w = lake.toWorld(p.x, p.y)
    fish?.splash(w.x, w.z)
    wake()
  }, passive)
  for (const type of ['scroll','wheel','keydown','touchmove']) window.addEventListener(type, interaction, passive)
  document.addEventListener('visibilitychange', suspend, {signal})
  function stop() {
    stopped = true
    clearTimeout(timer)
    cancelAnimationFrame(raf)
    events.abort()
    sizes.disconnect()
    visibility.disconnect()
    entries.disconnect()
    lake.dispose()
    delete stage.dataset.lake
    canvas.hidden = true
    stage.dataset.intro = 'done'
    stage.removeAttribute('data-sinking')
    delete stage.dataset.pond
    stage.dispatchEvent(new Event('pond:stopped'))
    drop.style.opacity = '0'
    dropMirror.style.opacity = '0'
    shade.style.opacity = '0'
    landing.style.removeProperty('transform')
    header.style.removeProperty('opacity')
    for (const el of [...lines, ...tiles, overline, lede]) {
      el.style.removeProperty('opacity')
      el.style.removeProperty('transform')
    }
  }
  canvas.addEventListener('webglcontextlost', stop, {once:true, signal})
  frame()
  return stop
}
