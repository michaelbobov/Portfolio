'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ERAS } from '@/app/data/eras';

// The time machine, as the date opens it: the years on a ruler, where you are marked, and a line saying what
// each year holds. Picking a year goes there. Used by the homepage and by 2035 (styles: surface.css .tl,
// with a dark tone in future.css).
export default function Timeline({ current, onPick, onClose, id }: { current: number; onPick: (i: number) => void; onClose: () => void; id: string }) {
  const [shown, setShown] = useState(current);
  const list = useRef<HTMLOListElement>(null);
  // (it opens with the focus on where you are, so ← → walk the years at once)
  useEffect(() => { list.current?.querySelectorAll<HTMLButtonElement>('button')[current]?.focus({ preventScroll: true }); }, [current]);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const bs = Array.from(list.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
    const at = bs.indexOf(document.activeElement as HTMLButtonElement);
    const next = Math.max(0, Math.min(bs.length - 1, (at < 0 ? current : at) + (e.key === 'ArrowRight' ? 1 : -1)));
    bs[next]?.focus();
  };
  return (
    <div className="tl" id={id} role="dialog" aria-label="Travel through time" onKeyDown={onKey}>
      <p className="tl-h">Travel through time</p>
      <ol ref={list} className="tl-years">
        {ERAS.map((e, i) => (
          <li key={e.year}>
            <button
              type="button"
              className={i === current ? 'is-here' : ''}
              aria-current={i === current ? 'true' : undefined}
              aria-describedby={`${id}-cap`}
              onPointerEnter={() => setShown(i)}
              onFocus={() => setShown(i)}
              onClick={() => (i === current ? onClose() : onPick(i))}
            >
              <span className="tl-y">{e.year}</span>
              <span className="tl-tick" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
      <p className="tl-cap" id={`${id}-cap`} aria-live="polite">
        {shown === current ? <b>You’re here. </b> : null}{ERAS[shown].look}
      </p>
    </div>
  );
}
