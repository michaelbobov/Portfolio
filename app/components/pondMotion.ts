import { Lake, bakeTitle, overlay, type CardState } from './pond/lake'
import { Swimmer, type Area, type Habitat } from './pond/swimmer'
import { Ocean } from './pond/ocean'
import { BRANCH_ASPECT, BRANCH_HIDDEN, BRANCH_RAISE } from './pond/blossom'

// The opening, in seconds. The name is there first, over calm water. Then one
// gentle ring opens from behind the name and spreads out over the whole pond.
// Each card comes up as the crest reaches it: the wave lifts it, tips it and
// lets it settle. The same front drives the water, the reveal and the cards,
// so they move as one thing.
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
  const overline = stage.querySelector<HTMLElement>('.overline')
  const lede = stage.querySelector<HTMLElement>('.lede')!
  const cards = Array.from(stage.querySelectorAll<HTMLElement>('.project'))
  const tiles = cards.map(el => el.querySelector('a')!)
  const lake = new Lake(canvas, wake)
  const oceanCanvas = stage.querySelector<HTMLCanvasElement>('[data-ocean]')
  const ocean = oceanCanvas ? new Ocean(oceanCanvas, wake) : null
  const events = new AbortController()
  const { signal } = events
  const passive = { passive: true, signal }
  // Each card's arrival: when it comes up through the water, and whether a pointer rests on it.
  const bodies = cards.map(() => ({ entered: Infinity, broke: false, held: false, due: Infinity, sinkAt: Infinity }))
  const states: CardState[] = cards.map(() => ({ alpha: 0, lift: 0, held: false }))
  const seen = cards.map(() => false)
  let bounds: {x: number; y: number; w: number; h: number}[] = []
  let raf = 0
  let layoutDirty = true
  let visible = true
  let origin = performance.now()
  let pausedAt: number | null = null
  let previous = 0
  let nextAmbient = 10 + Math.random()*6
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
  let habitat: Habitat
  let tileAt: {x: number; y: number; w: number; h: number}[] = []
  let row = true
  let width = 0, height = 0, ax = 0, ay = 0, vh = 0
  let reflecting = false
  let stopped = false
  let pendingClickSkip = false
  // Surface (0) or deep (1): where the visitor is, and how far the water has turned.
  let depthGoal = stage.dataset.depth === 'deep' ? 1 : 0
  let surfaceChangedAt = -Infinity
  let depthNow = depthGoal
  let koiFade = 1 - depthGoal
  // The point the view sinks toward on the way down: the koi, if it is there.
  let focus = { x: 0, y: 0 }
  // When the koi goes under on the way down, and the water closes over it.
  let diveAt = Infinity
  // The view waits for the koi to go first.
  let followFrom = 0
  if (depthGoal) bodies.forEach(b => { b.sinkAt = -1 })

  const time = () => ((pausedAt ?? performance.now()) - origin) / 1000
  function wake() {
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
      ocean?.resize(width, height)
      focus = { x: ax, y: ay }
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
    const words = [overline, title, lede].filter((el): el is HTMLElement => !!el).map(el => el.getBoundingClientRect())
    const wide = width > 760
    const below = header.getBoundingClientRect().bottom - rect.top
    const rightOfWords = Math.max(...words.map(r => r.right)) - rect.left
    const beside = wide && width - rightOfWords > 225
    const textBottom = words[words.length - 1].bottom - rect.top
    area = {
      left: beside ? rightOfWords + 15 : 12, right: width - 14,
      top: beside ? below + 17 : textBottom + 7,
      bottom: beside ? bounds[0].y - 40 : Math.max(textBottom + 55, bounds[0].y - 17),
      length: beside ? Math.min(208, width * .152) : Math.min(116, width * .27),
    }
    wordBoxes = [...words, header.getBoundingClientRect()].map(r =>
      new DOMRect(r.left - rect.left, r.top - rect.top, r.width, r.height))

    // Side by side on wide screens, turned a little toward the middle; stacked on phones.
    row = bounds.length > 1 && Math.abs(bounds[0].y - bounds[1].y) < 4
    tiles.forEach(el => el.style.removeProperty('transform'))
    lake.setCards(tiles, stage, row)
    const home = lake.worldArea(area)
    const rims = lake.cardRims()
    // Include fin width and caudal sway when reserving the HTML ink boxes.
    function exclusion(r:DOMRect,margin:number,level:number) {
      const corners=[r.left,r.right].flatMap(x=>[r.top,r.bottom].map(y=>lake.toWorld(x,y,level)))
      return {left:Math.min(...corners.map(p=>p.x))-margin,right:Math.max(...corners.map(p=>p.x))+margin,
        top:Math.min(...corners.map(p=>p.z))-margin,bottom:Math.max(...corners.map(p=>p.z))+margin}
    }
    const blocked = wordBoxes.map(r=>exclusion(r,home.length*.235+6,-26))
    // The whole pond is its water: side to side, header to below the work. It passes
    // under the words and the cards, but only stops or turns in open water.
    const lastCard = Math.max(...bounds.map(b => b.y + b.h))
    const roam = lake.worldArea({left:10,right:width-10,top:below+20,
      bottom:Math.min(height-20,Math.max(vh-30,lastCard+30)),length:area.length})
    const visits=row?rims:rims.slice(0,1)
    const bottom=Math.max(roam.bottom,...visits.map(p=>p.y))+home.length*.63
    // It may slip a little way off either side and come back.
    const safe=(x:number,y:number)=>x>roam.left-home.length*.9 && x<roam.right+home.length*.9 &&
      y>=roam.top && y<=bottom
    const open=(x:number,y:number)=>x>roam.left && x<roam.right && y>=roam.top && y<=bottom &&
      !blocked.some(b=>x>b.left && x<b.right && y>b.top && y<b.bottom)
    habitat={home,roam,safe,open,rims:visits}
    fish?.setHabitat(habitat)
    const reserved=[...wordBoxes,...bounds.map(b=>new DOMRect(b.x,b.y,b.w,b.h))]
    const petalBoxes=reserved.map(r=>exclusion(r,9,0))
    // The branch reaches in from the top-left corner, its cut base off the left edge, as
    // large as the open water left of the name and above the work allows.
    const textLeft=Math.min(...wordBoxes.slice(0,-1).map(r=>r.left))
    const room=(bounds[0].y-14)-(below-8)
    const branchW=wide
      ? Math.min(760,(textLeft-44)/(1-BRANCH_HIDDEN),room/(1-BRANCH_RAISE)*BRANCH_ASPECT)
      : Math.min(width*.62,(words[0].top-rect.top-below+34)*BRANCH_ASPECT)
    const branchH=branchW/BRANCH_ASPECT
    lake.setBlossom(-branchW*(wide?BRANCH_HIDDEN:.23),wide?below-8-branchH*BRANCH_RAISE:below-8,branchW,branchH,
      (x,z)=>!petalBoxes.some(b=>x>b.left && x<b.right && z>b.top && z<b.bottom))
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
    const reflected = still ? 1 - depthGoal : depthGoal
      ? 1 - ease(t, surfaceChangedAt, .55)
      : ease(t, surfaceChangedAt + 1.16, .58)
    lines.forEach((el, i) => {
      // The name is the first thing there: it settles onto the still water.
      const arrive = opening ? ease(t, .04 * i, .42) : 1
      place(el, arrive, (1 - arrive) * 10)
      if (i === lines.length - 1) lake.setTitleAlpha(arrive * reflected)
    })
    const eyebrow = opening ? ease(t, .08, .4) : 1
    if (overline) place(overline, eyebrow, (1 - eyebrow) * 6)
    const said = opening ? ease(t, .16, .42) : 1
    place(lede, said, (1 - said) * 8)
    // The navigation is there from the start.
    header.style.opacity = ''
  }

  function startFish() {
    if (fish || !visible || document.hidden) return
    // The koi rises into view beside the name as the water stills, and stays.
    fish = new Swimmer(habitat, p=>{
      const at=lake.koiOnPage(p.x,p.y)
      lake.dimple(at.x,at.y,time())
    })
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
      // One ring from behind the name, out to the corners of the screen in CROSS seconds.
      const far = Math.max(...[[0, 0], [width, 0], [0, vh], [width, vh]].map(([x, y]) => Math.hypot(x - ax, y - ay)))
      const speed = far / CROSS
      const arrivals = lake.sweepRing(ax, ay, WAVE, speed, 2.1)
      arrivals.forEach((at, i) => { bodies[i].due = at })
      const last = Math.max(...arrivals.filter((_, i) => seen[i]), WAVE + CROSS * .6)
      end = Math.min(last, WAVE + CROSS * 1.4) + SETTLE
    }
    if (opening && t >= end) {
      opening = false
      lake.endSweep()
      stage.dataset.intro = 'done'
      nextAmbient = t + 8 + Math.random() * 5
    }
    if (t >= diveAt) {
      diveAt = Infinity
      // One ring out of the place it went under, across the whole view.
      const far = Math.max(...[[0, 0], [width, 0], [0, vh], [width, vh]].map(([px, py]) => Math.hypot(px - focus.x, py - focus.y)))
      lake.sweepRing(focus.x, focus.y, t, far / .95, 1.7, false)
      ring(focus.x, focus.y, .9)
    }
    // A reversible depth coordinate also handles direction changes midway.
    const towards=depthGoal-depthNow
    const priorDepth=depthNow
    const waiting=depthGoal===1 && t<followFrom
    depthNow=still?depthGoal:waiting?depthNow:depthNow+Math.sign(towards)*Math.min(Math.abs(towards),dt/(depthGoal?2.38:1.96))
    const near=ease(depthNow,.025,.43)
    lake.deep=still?0:.64*ease(depthNow,.10,.58)
    koiFade=still?1:1-ease(depthNow,.32,.19)
    lake.koiFade=koiFade
    const zoom=still?1:1+1.28*near
    const centreX=width*(row?.59:.5),centreY=vh*(.48-.42*ease(depthNow,.26,.31))
    lake.setCamera(still?0:(focus.x-ax)*(1-1/zoom)+(focus.x-centreX)*near/zoom,
      still?0:(focus.y-ay)*(1-1/zoom)+(focus.y-centreY)*near/zoom,zoom)
    const oceanAlpha=still?depthGoal:ease(depthNow,.265,.265)
    const oceanDepth=still?1:ease(depthNow,.36,.64)
    const darkHeader = oceanDepth > .20 && oceanAlpha > .95
    if (header.hasAttribute('data-underwater') !== darkHeader) header.toggleAttribute('data-underwater', darkHeader)
    const descent=still || dt===0?0:(oceanDepth-ease(priorDepth,.36,.64))/dt*vh*1.48
    if (ocean && oceanCanvas) {
      oceanCanvas.style.opacity = oceanAlpha > .001 ? '1' : '0'
      if (oceanAlpha > .001) ocean.draw(t, Math.min(dt,.12), descent, oceanDepth, still, oceanAlpha)
    }
    if (!still && oceanAlpha === 1) {
      previous = t
      wake()
      return
    }
    words(t)
    // The koi comes in behind the wave.
    if (!fish && (still || t >= WAVE + .75)) startFish()
    if (still && fish) fish.pose.opacity = 1
    if (!still && oceanAlpha < 1) fish?.step(Math.min(dt, .12))
    if (!still && !depthGoal && t >= nextAmbient) {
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
      if (!depthGoal && rise > .15 && !b.broke) {
        b.broke = true
        // Breaking the surface sends a small ring out from its edges.
        ring(c.x + c.w * .5, c.y + c.h * .6, .28)
      }
      // The crest lifts it from under the water; it rides up a little past level and settles.
      const surfacing = 24 * Math.exp(-3.6 * u) * Math.cos(5.4 * u)
      // Diving, each card tips under and drifts down out of the light.
      const sink = ease(t, b.sinkAt, .8)
      Object.assign(states[i], { alpha: rise * (1 - sink), lift: (b.entered === Infinity ? -30 : -surfacing) - 34 * sink, held: b.held && !sink })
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
  stage.addEventListener('pond:depth', e => {
    const { deep, x, y } = (e as CustomEvent<{ deep: boolean; x?: number; y?: number }>).detail
    skip()
    const t = time()
    if (depthGoal === (deep ? 1 : 0)) return
    surfaceChangedAt = t
    depthGoal = deep ? 1 : 0
    fish?.point(null)
    // The water answers where you went in, or out.
    if (x !== undefined && y !== undefined && !still) {
      ring(x, y, deep ? .35 : .7)
      lake.travellingRing(x, y, t, deep ? .6 : 1.25)
    }
    // The koi leads the way down if it is in sight: it turns toward the middle of the
    // view, a few strong beats, and goes under; the water opens over it and we follow.
    const koi = fish && koiFade > .5 ? lake.koiOnPage(fish.pose.x, fish.pose.y) : null
    const view = stage.getBoundingClientRect()
    const inView = koi && koi.y + view.top > 0 && koi.y + view.top < innerHeight && koi.x > 0 && koi.x < width
    if (deep && inView && fish && !still) {
      const middle = lake.toWorld(width * .5, -view.top + innerHeight * .62, -26)
      const under = fish.dive({ x: middle.x, y: middle.z })
      focus = lake.koiOnPage(under.at.x, under.at.y)
      diveAt = t + under.delay
      followFrom = t + .34
      ocean?.guide(focus.x, t + 1.15)
    } else if (deep) focus = { x: ax, y: Math.min(ay, -view.top + innerHeight / 2) }
    if (deep) {
      const from = x ?? width / 2
      bodies.forEach((b, i) => { b.sinkAt = t + .1 + Math.abs(bounds[i].x + bounds[i].w / 2 - from) / Math.max(width, 1) * .35 })
    } else {
      diveAt = Infinity
      fish?.rise()
      bodies.forEach((b, i) => {
        b.sinkAt = Infinity
        // They come back up once the water has lightened.
        if (seen[i]) { b.entered = t + 1 + i * .12; b.broke = false }
      })
    }
    wake()
  }, {signal})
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
    if(!still && !depthGoal && e.pointerType==='mouse' && fish){
      const p=local(e)
      const open=isWater(e.target) && !e.buttons && !wordBoxes.some(r=>p.x>=r.left && p.x<=r.right && p.y>=r.top && p.y<=r.bottom)
      const w=open?lake.toWorld(p.x,p.y,-26):null
      fish.point(w && habitat.safe(w.x,w.z)?{x:w.x,y:w.z}:null)
    }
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
  stage.addEventListener('pointerleave', () => { trail = undefined; fish?.point(null) }, passive)
  // Pointing at the way down, the koi notices and comes to wait nearby, as a hint.
  document.querySelectorAll<HTMLElement>('[data-dive]').forEach(link => {
    link.addEventListener('pointerenter', (e: PointerEvent) => {
      if (still || depthGoal || opening || !fish || e.pointerType === 'touch') return
      const r = link.getBoundingClientRect(), s = stage.getBoundingClientRect()
      const w = lake.toWorld(r.left + r.width / 2 - s.left, Math.min(r.bottom + 60, innerHeight - 40) - s.top, -26)
      fish.lure({ x: w.x, y: w.z })
      wake()
    }, passive)
    link.addEventListener('pointerleave', () => fish?.lure(null), passive)
  })
  window.addEventListener('pointerdown', () => {
    pendingClickSkip = skip()
  }, passive)
  window.addEventListener('click', e => {
    const skipped = skip() || pendingClickSkip
    pendingClickSkip = false
    if (skipped || !stage.contains(e.target as Node) || !isWater(e.target)) return
    const p = local(e)
    if(depthGoal){ if(!still)ocean?.stir(p.x,p.y);return }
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
    cancelAnimationFrame(raf)
    events.abort()
    sizes.disconnect()
    visibility.disconnect()
    entries.disconnect()
    ocean?.dispose()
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
    if (oceanCanvas) oceanCanvas.style.opacity = '0'
    header.removeAttribute('data-underwater')
    header.style.removeProperty('opacity')
    for (const el of [...lines, ...tiles, lede, ...(overline ? [overline] : [])]) {
      el.style.removeProperty('opacity')
      el.style.removeProperty('transform')
    }
  }
  canvas.addEventListener('webglcontextlost', stop, {once:true, signal})
  frame()
  return stop
}
