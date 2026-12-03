'use client'

import { useEffect, useRef, useState } from 'react'

type State = 'off' | 'asking' | 'on' | 'denied'

const LABEL: Record<State, string> = {
  off: 'Reflection',
  asking: 'Allow camera…',
  on: 'Reflection',
  denied: 'No camera',
}

// Shows the visitor in the water using their own camera. The picture goes straight
// from the camera to the GPU on this device; nothing is recorded or sent.
export default function Reflection() {
  const [state, setState] = useState<State>('off')
  const button = useRef<HTMLButtonElement>(null)
  const stream = useRef<MediaStream | null>(null)

  const stage = () => button.current?.closest<HTMLElement>('.experience') ?? null
  function release() {
    stream.current?.getTracks().forEach(track => track.stop())
    stream.current = null
  }

  async function toggle() {
    const pond = stage()
    if (!pond) return
    if (state === 'on') {
      pond.dispatchEvent(new CustomEvent('pond:selfie', { detail: null }))
      // Let the reflection fade out of the water before the camera light goes off.
      setTimeout(release, 1000)
      setState('off')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) { setState('denied'); return }
    setState('asking')
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
      })
      release()
      stream.current = media
      const video = document.createElement('video')
      video.muted = true
      video.playsInline = true
      video.srcObject = media
      await video.play()
      pond.dispatchEvent(new CustomEvent('pond:selfie', { detail: video }))
      setState('on')
    } catch {
      release()
      setState('denied')
    }
  }

  useEffect(() => {
    const pond = stage()
    const stopped = () => { release(); setState('off') }
    pond?.addEventListener('pond:stopped', stopped)
    return () => { pond?.removeEventListener('pond:stopped', stopped); release() }
  }, [])

  return (
    <button
      ref={button}
      type="button"
      className="reflect"
      aria-pressed={state === 'on'}
      disabled={state === 'asking'}
      onClick={toggle}
      title="See yourself in the water. Uses your camera on this device only; nothing is recorded or sent."
    >
      <span className="reflect-label">{LABEL[state]}</span>
    </button>
  )
}
