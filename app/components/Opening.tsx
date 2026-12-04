'use client'

import { useEffect, useRef, type ReactNode } from 'react'

// Begin before hydration. A slow or failed bundle releases all of the real HTML.
const prepare = `(() => {
  const stage = document.currentScript.parentElement;
  if (location.hash === '#experiments') {
    stage.dataset.depth = document.documentElement.dataset.depth = 'deep';
    stage.dataset.depthInstant = '';
    return;
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { stage.dataset.intro = 'quiet'; return; }
  if (location.hash || window.scrollY || document.hidden) return;
  const events = new AbortController();
  function release() { stage.dataset.intro = 'done'; clearTimeout(timeout); events.abort(); }
  const timeout = setTimeout(release, 2450);
  for (const type of ['pointerdown','click','keydown','wheel','touchmove','scroll','pagehide']) {
    window.addEventListener(type, release, {capture:true, passive:true, signal:events.signal});
  }
  stage.addEventListener('pond:ready', () => { clearTimeout(timeout); events.abort(); }, {signal:events.signal});
  stage.dataset.intro = 'preparing';
})()`

export default function Opening({ children }: { children: ReactNode }) {
  const stageRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const stage = stageRef.current!
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let stopped = false
    let stopPond: (() => void) | undefined

    async function configure() {
      stopPond?.()
      stopPond = undefined
      if (motion.matches) stage.dataset.intro = 'quiet'
      try {
        const { startPond } = await import('./pondMotion')
        if (!stopped && !stopPond) stopPond = startPond(stage, motion.matches)
      } catch {
        stage.dataset.intro = 'done'
      }
    }
    void configure()
    motion.addEventListener('change', configure)
    return () => {
      stopped = true
      stopPond?.()
      motion.removeEventListener('change', configure)
    }
  }, [])

  return (
    <div className="experience" ref={stageRef} suppressHydrationWarning>
      {children}
      <script dangerouslySetInnerHTML={{ __html: prepare }} />
    </div>
  )
}
