'use client'

import { useEffect } from 'react'

// Surface and deep are one page. Links marked data-dive take the visitor under
// (#experiments); links marked data-surface bring them back up. The address,
// back and forward follow, and the water hears where the visitor went in.
export default function Depths() {
  useEffect(() => {
    const stage = document.querySelector<HTMLElement>('.experience')
    const surface = stage?.querySelector<HTMLElement>('[data-surface-layer]')
    const depths = stage?.querySelector<HTMLElement>('#experiments')
    if (!stage || !surface || !depths) return
    let timer = 0

    function apply(deep: boolean, origin?: { x: number; y: number }, moveFocus = true) {
      const was = stage!.dataset.depth === 'deep'
      stage!.dataset.depth = deep ? 'deep' : 'surface'
      surface!.inert = deep
      depths!.inert = !deep
      document.documentElement.dataset.depth = stage!.dataset.depth
      if (was === deep) return
      if (moveFocus) delete stage!.dataset.depthInstant
      stage!.dispatchEvent(new CustomEvent('pond:depth', { detail: { deep, ...origin } }))
      clearTimeout(timer)
      if (!moveFocus) return
      const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches
      timer = window.setTimeout(() => {
        const target = deep ? depths!.querySelector<HTMLElement>('h2') : surface!.querySelector<HTMLElement>('[data-dive]')
        target?.focus({ preventScroll: true })
      }, deep && !quiet ? 1800 : 0)
    }

    // Arriving at #experiments: already down there, without the dive.
    const direct = location.hash === '#experiments'
    apply(direct, undefined, false)
    let arrival = 0
    function settleArrival() {
      cancelAnimationFrame(arrival)
      arrival = requestAnimationFrame(() => {
        if (stage!.dataset.depthInstant === undefined || location.hash !== '#experiments') return
        depths!.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
        window.scrollTo({ top: 0, behavior: 'instant' })
      })
    }
    if (direct) {
      settleArrival()
      window.addEventListener('pageshow', settleArrival, { once: true })
      stage.addEventListener('pond:ready', settleArrival, { once: true })
    }

    function where(event: MouseEvent, link: Element) {
      const r = stage!.getBoundingClientRect()
      // A keyboard "click" has no pointer position: use the link itself.
      if (event.detail === 0) {
        const b = link.getBoundingClientRect()
        return { x: b.left + b.width / 2 - r.left, y: b.top + b.height / 2 - r.top }
      }
      return { x: event.clientX - r.left, y: event.clientY - r.top }
    }
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = (event.target as Element).closest('[data-dive], [data-surface]')
      if (!link) return
      const deep = link.hasAttribute('data-dive')
      const isDeep = stage!.dataset.depth === 'deep'
      // At the surface, Work and the name are ordinary links on the page.
      if (!deep && !isDeep) return
      event.preventDefault()
      if (deep === isDeep) return
      const hash = deep ? '#experiments' : (link.getAttribute('href') ?? '#top')
      history.pushState(null, '', hash === '#top' ? location.pathname : hash)
      const origin = where(event, link)
      apply(deep, origin)
      const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches
      if (deep || hash === '#top') window.scrollTo({ top: 0, behavior: quiet ? 'auto' : 'smooth' })
      else document.querySelector(hash)?.scrollIntoView({ behavior: quiet ? 'auto' : 'smooth' })
    }
    const onPop = () => apply(location.hash === '#experiments')
    document.addEventListener('click', onClick)
    window.addEventListener('popstate', onPop)
    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(arrival)
      window.removeEventListener('pageshow', settleArrival)
      stage!.removeEventListener('pond:ready', settleArrival)
      document.removeEventListener('click', onClick)
      window.removeEventListener('popstate', onPop)
    }
  }, [])
  return null
}
