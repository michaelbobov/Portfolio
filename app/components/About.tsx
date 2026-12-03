'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './About.module.css'

// The message in the bottle: a letter about him. Its centre is a set of three
// nesting dolls; each one opens onto the next part of the story. The words are
// his, from the earlier About page.
const LINKEDIN = 'https://www.linkedin.com/in/michael-bobov-94b61b202/'
const OTHER_ABOUT = 'https://about.michaelbobov.com/'
const RESUME = '/Michael%20Bobov%20-%20Product%20Designer.pdf'
const SHAPE = 'M100 8C140 8 160 38 160 76C160 96 152 104 154 116C158 136 184 160 184 200C184 236 166 252 150 252H50C34 252 16 236 16 200C16 160 42 136 46 116C48 104 40 96 40 76C40 38 60 8 100 8Z'
const TOP = 'M-20 -40H220V150H170A70 11 0 0 1 30 150H-20Z'
const BOTTOM = 'M-20 150H30A70 11 0 0 0 170 150H220V280H-20Z'
const DOLLS = ['/dolls/doll-1-front.webp', '/dolls/doll-2-front.webp', '/dolls/me-front.webp']
const NewTab = () => <span className="sr-only"> (opens in a new tab)</span>

const CHAPTERS = [
  {
    title: 'Why the nesting dolls?',
    body: (
      <>
        <p>Beyond being a nod to my heritage, I like to think of design as a process of uncovering layers. What looks simple on the surface often has something much more interesting underneath. The more you explore, question, and understand, the closer you get to what really matters.</p>
        <p><strong>That’s how I approach design.</strong> I like understanding the people behind the problem, questioning assumptions, and finding ways to make complicated things feel intuitive.</p>
      </>
    ),
  },
  {
    title: 'Where I am now',
    body: (
      <>
        <p>I’m currently pursuing my Master’s in Human-Computer Interaction + Design at the University of Washington. I’m particularly interested in the intersection of design, emerging technology, and human behavior.</p>
        <p>I’m also a builder at heart. Whether I’m prototyping new interactions, experimenting with AI, or building products like Versum Health, I love taking ideas beyond Figma and making them real.</p>
      </>
    ),
  },
  {
    title: 'Outside of design?',
    body: (
      <>
        <p>I’ve been acting since I was six, love surfing, playing guitar, exploring new places, and getting lost in creative side projects.</p>
        <p>I think those experiences are a big part of what makes me a designer. Curiosity doesn’t stop when I close my laptop.</p>
        <p>For a less serious version of this page, try my <a href={OTHER_ABOUT} target="_blank" rel="noopener noreferrer">other About site<NewTab /></a>, a Windows 3.1 desktop where you can play Minesweeper.</p>
      </>
    ),
  },
]

function Doll({ src, i }: { src: string; i: number }) {
  const id = `letter-doll-${i}`
  return (
    <svg viewBox="0 0 200 260" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={`${id}-s`}><path d={SHAPE} /></clipPath>
        <clipPath id={`${id}-t`}><path d={TOP} /></clipPath>
        <clipPath id={`${id}-b`}><path d={BOTTOM} /></clipPath>
      </defs>
      <ellipse cx="100" cy="255" rx="62" ry="4.5" fill="#1b2740" opacity=".22" />
      <g className={styles.bottom}>
        <g clipPath={`url(#${id}-s)`}><image href={src} width="200" height="260" clipPath={`url(#${id}-b)`} /></g>
        <path d="M30 222c-3-14 0-28 8-40" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="7" strokeLinecap="round" />
      </g>
      <g className={styles.top}>
        <g clipPath={`url(#${id}-s)`}><image href={src} width="200" height="260" clipPath={`url(#${id}-t)`} /></g>
        <path d="M58 46c8-15 20-24 34-28" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="7" strokeLinecap="round" />
      </g>
    </svg>
  )
}

export default function About() {
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLElement | null>(null)
  const [layer, setLayer] = useState(0)

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const opener = (event.target as Element).closest<HTMLElement>('[data-about]')
      if (!opener || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !dialog.current?.showModal) return
      event.preventDefault()
      trigger.current = opener
      setLayer(0)
      if (!dialog.current.open) dialog.current.showModal()
    }
    document.addEventListener('click', onClick)
    if (location.hash === '#about') dialog.current?.showModal()
    return () => document.removeEventListener('click', onClick)
  }, [])

  function closed() {
    if (location.hash === '#about') history.replaceState(null, '', location.pathname)
    trigger.current?.focus({ preventScroll: true })
    trigger.current = null
  }

  const last = layer === CHAPTERS.length - 1
  return (
    <dialog
      ref={dialog}
      id="about"
      className={styles.letter}
      aria-labelledby="about-title"
      onClose={closed}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}
    >
      <div className={styles.paper}>
        <button className={styles.close} type="button" aria-label="Close" onClick={() => dialog.current?.close()}>
          <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m5 5 10 10m0-10L5 15" /></svg>
        </button>
        <header className={styles.head}>
          <img className={styles.photo} src="/about/portrait.webp" alt="Michael Bobov, smiling" width="900" height="900" />
          <div>
            <p className={styles.kicker}>A little about me.</p>
            <h2 id="about-title" className={styles.title}>There’s more beneath the surface.</h2>
          </div>
        </header>
        <p className={styles.hello}>
          Hey, I’m Michael! I’m a Russian-American product designer, creative thinker, and someone who loves turning ideas into things people can actually use.
        </p>
        <ul className={styles.facts} aria-label="Right now">
          <li><span>Studying</span>Master’s in HCI + Design, University of Washington</li>
          <li><span>Building</span>Versum Health</li>
          <li><span>Based in</span>Seattle</li>
        </ul>

        <section className={styles.set} aria-labelledby="doll-title">
          <button
            type="button"
            className={styles.dolls}
            data-layer={layer}
            onClick={() => setLayer(last ? 0 : layer + 1)}
            aria-label={last ? 'Put the dolls back together' : `Open the doll: ${CHAPTERS[layer + 1].title}`}
          >
            {DOLLS.map((src, i) => (
              <span key={src} className={styles.doll} data-state={i < layer ? 'open' : i === layer ? 'here' : 'inside'} style={{ ['--i' as string]: i }}>
                <Doll src={src} i={i} />
              </span>
            ))}
          </button>
          <div className={styles.chapter} aria-live="polite">
            <p className={styles.step}>{layer + 1} of {CHAPTERS.length}</p>
            <h3 id="doll-title" key={CHAPTERS[layer].title} className={styles.chapterTitle}>{CHAPTERS[layer].title}</h3>
            <div key={layer} className={styles.body}>{CHAPTERS[layer].body}</div>
            <button type="button" className={styles.open} onClick={() => setLayer(last ? 0 : layer + 1)}>
              {last ? 'Put them back together' : 'Open the doll'}
              <span aria-hidden="true">{last ? ' ↺' : ' →'}</span>
            </button>
          </div>
        </section>

        <ul className={styles.links}>
          <li><a href="mailto:michaelbobov@gmail.com">Say hello</a></li>
          <li><a href={RESUME} target="_blank" rel="noopener noreferrer">Résumé <span aria-hidden="true">↗</span><span className="sr-only"> (PDF, opens in a new tab)</span></a></li>
          <li><a href={LINKEDIN} target="_blank" rel="noopener noreferrer">LinkedIn <span aria-hidden="true">↗</span><NewTab /></a></li>
        </ul>
      </div>
    </dialog>
  )
}
