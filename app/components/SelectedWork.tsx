'use client'

import { useEffect, useRef, useState, type MouseEvent } from 'react'
import styles from './SelectedWork.module.css'

const projects = [
  {
    name: 'Versum Health',
    category: 'Healthcare access',
    meta: 'Live MVP · Web · 2025',
    description: 'A live marketplace I co-founded for uninsured dental patients and dental students.',
    video: '/versum-overview.mp4',
    poster: '/posters/versum-health.webp',
    device: '/devices/versum.webp',
    duration: '0:16',
  },
  {
    name: 'Inkling',
    category: 'Thought capture',
    meta: 'Pre-launch · Mac · 2026',
    description: 'A pre-launch Mac app I built in two weeks that files each thought as an event, to-do, idea or note.',
    video: '/inkling-tour.mp4',
    poster: '/posters/inkling.webp',
    device: '/devices/inkling.webp',
    duration: '0:25',
  },
  {
    name: 'Spotify Loop',
    category: 'Music playback',
    meta: 'Concept · Mobile · 2025',
    description: 'A one-week concept for looping part of a song inside Spotify.',
    video: '/spotify-loop-overview.mp4',
    poster: '/posters/spotify-loop.webp',
    device: '/devices/spotify-loop.webp',
    duration: '0:15',
  },
]

type Project = (typeof projects)[number]

export default function SelectedWork() {
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLAnchorElement | null>(null)
  const [project, setProject] = useState<Project | null>(null)

  useEffect(() => {
    if (project && !dialog.current?.open) dialog.current?.showModal()
  }, [project])

  function openVideo(event: MouseEvent<HTMLAnchorElement>, nextProject: Project) {
    if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey || !dialog.current?.showModal) return
    event.preventDefault()
    trigger.current = event.currentTarget
    setProject(nextProject)
  }

  function restoreFocus() {
    setProject(null)
    trigger.current?.focus({ preventScroll: true })
    trigger.current = null
  }

  return (
    <section id="work" className="work" aria-label="Selected work" tabIndex={-1}>
      <div className={styles.grid}>
        {projects.map((item, index) => (
          <article className="project" key={item.name}>
            <span className="project-shadow" aria-hidden="true" />
            <a
              className={styles.tile}
              href={item.video}
              aria-label={`Play ${item.name} overview (${item.duration})`}
              aria-haspopup="dialog"
              onClick={(event) => openVideo(event, item)}
            >
              <div className={styles.preview}>
                <img src={item.device} alt="" width="1000" height="620" decoding="async" />
                <span className={styles.play} aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor">
                    <path d="M4.6 2.9a.85.85 0 0 1 1.28-.73l8 4.64a.85.85 0 0 1 0 1.47l-8 4.64a.85.85 0 0 1-1.28-.74z" />
                  </svg>
                  {item.duration}
                </span>
              </div>
              <div className={styles.caption}>
                <span className={styles.number} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <h2>{item.name}</h2>
                <p>{item.category}</p>
              </div>
            </a>
            <noscript>
              <details className={styles.details}>
                <summary>Project details</summary>
                <p>{item.meta}</p>
                <p>{item.description}</p>
              </details>
            </noscript>
          </article>
        ))}
      </div>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="video-title"
        aria-describedby="video-description"
        onClose={restoreFocus}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close()
        }}
      >
        {project && (
          <div>
            <div className={styles.dialogHeader}>
              <div>
                <h2 id="video-title">{project.name}</h2>
                <p>{project.meta}</p>
              </div>
              <button className={styles.close} type="button" aria-label="Close video" onClick={() => dialog.current?.close()}>
                <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="m5 5 10 10m0-10L5 15" />
                </svg>
              </button>
            </div>
            <video
              key={project.video}
              controls
              playsInline
              autoPlay
              muted
              poster={project.poster}
              src={project.video}
              aria-label={`${project.name} product walkthrough`}
            />
            <p className={styles.description} id="video-description">{project.description}</p>
          </div>
        )}
      </dialog>
    </section>
  )
}
