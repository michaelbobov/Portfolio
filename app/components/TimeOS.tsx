'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode, type WheelEvent as RWheelEvent } from 'react';
import Link from 'next/link';
import { Pixelify_Sans } from 'next/font/google';
import { ERAS } from '@/app/data/eras';
import { skyPhase, sunElevation } from '@/app/data/sun';
import { EMAIL, RESUME } from '@/app/components/Site';

// MichaelOS, the hidden layer of the homepage: the plain page turns into a desktop in place (Surface opens
// it), and the time machine on the right takes the whole desktop to another year. The windows and the work
// stay the same; each era dresses them its own way (timeos.css, [data-era]). 2026 has the real sky in
// Seattle as its wallpaper.

// (only the 1984 desktop uses it, so it isn't preloaded with the page)
const pixel = Pixelify_Sans({ subsets: ['latin'], variable: '--font-pixel', preload: false, display: 'swap' });

export type OsProject = {
  id: string; name: string; headline: string; summary: string; meta: string; platform: string; year: string; status: string;
  link: string; poster: string; live?: string; video?: string; outcome?: string; label?: string;
};
export type OsSide = {
  id: string; name: string; status?: string; tag: string; line: string; href?: string; external?: boolean; cta?: string;
  fact?: string; shot?: { src: string; w: number; h: number; alt: string };
};
export type OsSky = {
  place: string; timeZone: string; lat: number; lon: number;
  scenes: { day?: string; golden?: string; dusk: string; night?: string };
  weather: { temp: number; words: string } | null;
};
export type WinKind = 'work' | 'side' | 'about' | 'contact' | 'sky' | `p:${string}`;
export type OsStart = { era: number; win?: WinKind };

type Win = { id: WinKind; x: number; y: number; z: number };

const LINKEDIN = 'https://www.linkedin.com/in/michael-bobov-94b61b202/';
const WIDTH: Record<string, number> = { work: 540, side: 580, about: 520, contact: 400, sky: 380, p: 600 };
const widthOf = (id: WinKind) => WIDTH[id.startsWith('p:') ? 'p' : id];
const PHASES = ['Day', 'Golden hour', 'Dusk', 'Night'];
const ORDER = ['day', 'golden', 'dusk', 'night'] as const;
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function TimeOS({ start, projects, side, sky, onExit, onEra, onGo }: {
  start: OsStart; projects: OsProject[]; side: OsSide[]; sky: OsSky; onExit: () => void; onEra: (year: number) => void;
  /** a year that isn't a desktop (2026, the homepage; 2035, the adaptive one): Surface takes over */
  onGo: (era: number) => void;
}) {
  const [era, setEra] = useState(start.era);
  const zTop = useRef(1);
  const place = useCallback((id: WinKind, n: number): Win => {
    const vw = typeof window === 'undefined' ? 1280 : window.innerWidth;
    const w = widthOf(id);
    const x = Math.max(132, Math.min(Math.round(vw * 0.5 - w / 2 - 40) + n * 32, vw - w - 120));
    return { id, x, y: 64 + n * 30, z: ++zTop.current };
  }, []);
  const [wins, setWins] = useState<Win[]>(() => [place(start.win ?? 'work', 0)]);
  const [selected, setSelected] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  // (the first time in a visit, the time machine says what it is for a few seconds)
  const [hint, setHint] = useState(false);
  const [warp, setWarp] = useState<{ from: number; to: number } | null>(null);
  const [off, setOff] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const year = ERAS[era].year;
  const top = wins.reduce<Win | null>((a, w) => (!a || w.z > a.z ? w : a), null);

  // ---------- windows ----------
  const open = (id: WinKind) => {
    setMenu(false);
    setWins((ws) => (ws.some((w) => w.id === id) ? ws.map((w) => (w.id === id ? { ...w, z: ++zTop.current } : w)) : [...ws, place(id, ws.length % 6)]));
  };
  const close = (id: WinKind) => setWins((ws) => ws.filter((w) => w.id !== id));
  const focus = (id: WinKind) => setWins((ws) => (ws.find((w) => w.id === id)?.z === zTop.current ? ws : ws.map((w) => (w.id === id ? { ...w, z: ++zTop.current } : w))));

  // dragging by the title bar (not on small screens, where each window is a sheet)
  const drag = useRef<{ id: WinKind; dx: number; dy: number } | null>(null);
  const barDown = (w: Win) => (e: RPointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button') || window.innerWidth < 700) return;
    focus(w.id);
    drag.current = { id: w.id, dx: e.clientX - w.x, dy: e.clientY - w.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const barMove = (e: RPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const x = Math.max(-200, Math.min(e.clientX - d.dx, window.innerWidth - 120));
    const y = Math.max(28, Math.min(e.clientY - d.dy, window.innerHeight - 60));
    setWins((ws) => ws.map((w) => (w.id === d.id ? { ...w, x, y } : w)));
  };
  const barUp = () => { drag.current = null; };

  // ---------- the time machine ----------
  const timers = useRef<number[]>([]);
  const travel = (to: number) => {
    if (to < 0 || to >= ERAS.length || to === era || warp) return;
    setHint(false);
    // (out of the desktops: the year rolls, then the homepage or 2035 takes over)
    if (ERAS[to].kind !== 'desktop') {
      if (reduced()) { onGo(to); return; }
      setWarp({ from: year, to: ERAS[to].year });
      timers.current.push(window.setTimeout(() => onGo(to), 480));
      return;
    }
    onEra(ERAS[to].year);
    if (reduced()) { setEra(to); return; }
    setWarp({ from: year, to: ERAS[to].year });
    timers.current.push(window.setTimeout(() => setEra(to), 420), window.setTimeout(() => setWarp(null), 950));
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  // (the clock in the menu bar points at the machine: it glows, and its year wheel takes the focus)
  const nudge = () => {
    setHint(true);
    document.querySelector<HTMLElement>('.tm-wheel')?.focus({ preventScroll: true });
    timers.current.push(window.setTimeout(() => setHint(false), 2600));
  };
  // ← and → travel a year back or forward from anywhere on the desktop
  const travelRef = useRef(travel);
  travelRef.current = travel;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
      e.preventDefault();
      travelRef.current(era + (e.key === 'ArrowLeft' ? -1 : 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [era]);
  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem('mb-tm-hint') === '1'; } catch { /* (private mode: just show it) */ }
    if (seen) return;
    // (marked as seen only once it has shown)
    const a = window.setTimeout(() => {
      setHint(true);
      try { sessionStorage.setItem('mb-tm-hint', '1'); } catch { /* (fine) */ }
    }, 900);
    const b = window.setTimeout(() => setHint(false), 6500);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);

  // ---------- leaving: the screen switches off, then the plain page comes back ----------
  const exit = useCallback(() => {
    if (reduced()) { onExit(); return; }
    setOff(true);
    window.setTimeout(onExit, 460);
  }, [onExit]);

  // Esc: the menu, then the front window, then the whole desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (menu) { setMenu(false); return; }
      if (top) { close(top.id); return; }
      exit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu, top, exit]);
  useEffect(() => { root.current?.focus({ preventScroll: true }); }, []);

  // ---------- the clock: the time there now, on today's date in the year the desktop is in ----------
  const now = useNow();
  const fmtTime = now ? new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: sky.timeZone }).format(now) : '';
  const md = now ? new Intl.DateTimeFormat('en-US', { month: 'numeric', day: 'numeric', timeZone: sky.timeZone }).formatToParts(now) : [];
  const m = Number(md.find((p) => p.type === 'month')?.value ?? 1), d = Number(md.find((p) => p.type === 'day')?.value ?? 1);
  const then = new Date(Date.UTC(year, m - 1, d));
  const fmtDate = now ? new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(then) : '';
  const fmtMonthDay = now ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(then) : '';

  // ---------- the sky in Seattle (2026's wallpaper, and the Sky window) ----------
  const phase = now ? skyPhase(sunElevation(now, sky.lat, sky.lon)) : 0;
  const pi = Math.floor(phase), pk = phase - pi;
  const sceneOf = (k: (typeof ORDER)[number]) => sky.scenes[k] ?? sky.scenes.dusk;

  const title = (id: WinKind) => {
    if (id.startsWith('p:')) return projects.find((p) => `p:${p.id}` === id)?.name ?? '';
    return { work: 'Work', side: 'Side projects', about: 'About me', contact: 'Contact', sky: sky.place }[id as string] ?? '';
  };

  const content = (id: WinKind): ReactNode => {
    if (id === 'work') return (
      <div className="tw-files">
        {projects.map((p) => (
          <button key={p.id} type="button" className="tw-file" onClick={() => open(`p:${p.id}`)}>
            <img src={p.poster} alt="" width={2100} height={900} loading="lazy" decoding="async" />
            <span className="tw-file-n">{p.name}</span>
            <span className="tw-file-s">{p.status} · {p.year}</span>
          </button>
        ))}
      </div>
    );
    if (id.startsWith('p:')) {
      const p = projects.find((q) => `p:${q.id}` === id);
      if (!p) return null;
      return (
        <article className="tw-doc">
          <img className="tw-pic" src={p.poster} alt="" width={2100} height={900} decoding="async" />
          <h3>{p.headline}</h3>
          <dl className="tw-facts">
            <div><dt>Role</dt><dd>{p.meta}</dd></div>
            <div><dt>Platform</dt><dd>{p.platform}</dd></div>
            <div><dt>Year</dt><dd>{p.year}</dd></div>
            <div><dt>Status</dt><dd>{p.status}</dd></div>
          </dl>
          <p>{p.summary}</p>
          <div className="tw-actions">
            <Link className="tw-btn is-main" href={p.link}>Open the case study</Link>
            {p.live && <a className="tw-btn" href={p.live} target="_blank" rel="noopener noreferrer">Visit the live site<span className="sr-only"> (opens in a new tab)</span></a>}
          </div>
        </article>
      );
    }
    if (id === 'side') return (
      <ul className="tw-list">
        {side.map((s) => (
          <li key={s.id}>
            <div className="tw-list-h"><b>{s.name}</b><span>{s.status ? `${s.status} · ` : ''}{s.tag}</span></div>
            <p>{s.line}</p>
            {s.href && s.href !== '/' && (s.external
              ? <a className="tw-link" href={s.href} target="_blank" rel="noopener noreferrer">{s.cta ?? 'Open'} ↗<span className="sr-only"> (opens in a new tab)</span></a>
              : <Link className="tw-link" href={s.href}>{s.cta ?? 'Open'}</Link>)}
          </li>
        ))}
      </ul>
    );
    if (id === 'about') return (
      <article className="tw-doc">
        <h3>Hey, I’m Michael!</h3>
        <p>I’m a Russian-American product designer, creative thinker, and someone who loves turning ideas into things people can actually use.</p>
        <p>I’m currently pursuing my Master’s in Human-Computer Interaction + Design at the University of Washington. I’m particularly interested in the intersection of design, emerging technology, and human behavior.</p>
        <p>I’ve been acting since I was six, love surfing, playing guitar, exploring new places, and getting lost in creative side projects.</p>
        <div className="tw-actions">
          <Link className="tw-btn is-main" href="/about">The full About page</Link>
          <button type="button" className="tw-btn" onClick={() => open('contact')}>Contact</button>
        </div>
      </article>
    );
    if (id === 'contact') return (
      <article className="tw-doc">
        <p>I’m a product designer and builder. Write about a role, a project, or something you’re making.</p>
        <ul className="tw-lines">
          <li><span>Email</span><a href={EMAIL}>michaelbobov@gmail.com</a></li>
          <li><span>LinkedIn</span><a href={LINKEDIN} target="_blank" rel="noopener noreferrer">michael-bobov<span className="sr-only"> (opens in a new tab)</span></a></li>
          <li><span>Résumé</span><a href={RESUME} target="_blank" rel="noopener noreferrer">PDF ↗<span className="sr-only"> (opens in a new tab)</span></a></li>
        </ul>
      </article>
    );
    if (id === 'sky') return <SkyWin sky={sky} now={now} phase={phase} time={fmtTime} scene={sceneOf(ORDER[Math.min(3, Math.round(phase))])} />;
    return null;
  };

  const ICONS: { id: WinKind | 'resume'; label: string; glyph: ReactNode }[] = [
    { id: 'work', label: 'Work', glyph: <Folder /> },
    { id: 'side', label: 'Side projects', glyph: <Folder /> },
    { id: 'about', label: 'About me', glyph: <Doc /> },
    { id: 'contact', label: 'Contact', glyph: <Mail /> },
    { id: 'sky', label: sky.place.split(',')[0], glyph: <SunIcon /> },
    { id: 'resume', label: 'Résumé.pdf', glyph: <Doc pdf /> },
  ];
  const activate = (id: WinKind | 'resume') => (id === 'resume' ? window.open(RESUME, '_blank', 'noopener') : open(id));

  return (
    <div
      ref={root}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`MichaelOS, ${year}`}
      className={`tw ${pixel.variable}${off ? ' is-off' : ''}${warp ? ' is-warping' : ''}`}
      data-era={ERAS[era].id}
      onPointerDown={(e) => {
        const t = e.target as HTMLElement;
        if (!t.closest('.tw-menu, .tw-mb')) setMenu(false);
      }}
    >
      {/* 2026's wallpaper: the painting of the sky there for this time of day, crossfading to the next */}
      <div className="tw-sky" aria-hidden="true">
        {ORDER.map((k, j) => (
          <div key={k} style={{ backgroundImage: `url(${sceneOf(k)})`, opacity: j === pi ? 1 : j === pi + 1 ? pk : 0 } as CSSProperties} />
        ))}
      </div>

      <div className="tw-desk" onPointerDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
        <ul className="tw-icons" aria-label="Desktop">
          {ICONS.map((ic) => (
            <li key={ic.id}>
              <button
                type="button"
                className={`tw-icon${selected === ic.id ? ' is-sel' : ''}`}
                // (a click selects and a double-click opens, as on a desktop; a tap, or Enter, opens straight away)
                onClick={(e) => { setSelected(ic.id); if (e.detail === 0 || window.matchMedia('(pointer: coarse)').matches) activate(ic.id); }}
                onDoubleClick={() => activate(ic.id)}
              >
                <span className="tw-ic" aria-hidden="true">{ic.glyph}</span>
                <span className="tw-icon-l">{ic.label}</span>
              </button>
            </li>
          ))}
        </ul>

        {wins.map((w) => (
          <section
            key={w.id}
            className={`tw-win${top?.id === w.id ? ' is-top' : ''}`}
            aria-label={title(w.id)}
            style={{ left: w.x, top: w.y, zIndex: 10 + w.z, '--w': `${widthOf(w.id)}px` } as CSSProperties}
            onPointerDown={() => focus(w.id)}
          >
            <header className="tw-title" onPointerDown={barDown(w)} onPointerMove={barMove} onPointerUp={barUp} onPointerCancel={barUp}>
              <button type="button" className="tw-close" aria-label={`Close ${title(w.id)}`} onClick={() => close(w.id)}><span aria-hidden="true">×</span></button>
              <h2>{title(w.id)}</h2>
            </header>
            <div className="tw-body">{content(w.id)}</div>
          </section>
        ))}
      </div>

      {/* the menu bar (along the top; in 1995 it's a taskbar along the bottom, with the open windows on it) */}
      <header className="tw-bar">
        <button type="button" className="tw-mb" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>MB</button>
        <span className="tw-os">MichaelOS <b>{year}</b></span>
        <div className="tw-tasks">
          {wins.map((w) => (
            <button key={w.id} type="button" className={top?.id === w.id ? 'is-on' : ''} onClick={() => focus(w.id)}>{title(w.id)}</button>
          ))}
        </div>
        <span className="tw-sp" />
        <button type="button" className="tw-clock" title="Change the date: the time machine" onClick={() => { setMenu(false); nudge(); }}>
          <span className="tw-date">{fmtDate} </span>{fmtTime}
        </button>
        <button type="button" className="tw-exit" onClick={exit}>Back to the surface</button>
      </header>
      {menu && (
        <div className="tw-menu" role="menu">
          {(['work', 'side', 'about', 'contact', 'sky'] as WinKind[]).map((id) => (
            <button key={id} type="button" role="menuitem" onClick={() => open(id)}>{title(id)}</button>
          ))}
          <hr />
          <button type="button" role="menuitem" onClick={exit}>Back to the surface</button>
        </div>
      )}

      {/* the time machine: a console along the bottom, the one thing that looks the same in every year */}
      <Machine era={era} present={fmtDate} monthDay={fmtMonthDay} busy={!!warp} hint={hint} onTravel={travel} />

      {warp && <Warp from={warp.from} to={warp.to} />}
    </div>
  );
}

// ---------- the time machine: where you are, a year wheel for where you're going, and the button that goes ----------
const ROW = 28;
function Machine({ era, present, monthDay, busy, hint, onTravel }: {
  era: number; present: string; monthDay: string; busy: boolean; hint: boolean; onTravel: (to: number) => void;
}) {
  const last = ERAS.length - 1;
  const [dest, setDest] = useState(era);
  // (after any trip, by the button or the arrow keys, the wheel sits on where you are)
  useEffect(() => { setDest(era); }, [era]);
  const step = (d: number) => setDest((v) => Math.max(0, Math.min(last, v + d)));
  const armed = dest !== era;
  const years = ERAS[dest].year - ERAS[era].year;

  // rolling the wheel: drag it (it follows the finger, so dragging down brings the later year above into the
  // window), scroll it, or use the keys
  const drag = useRef<{ y: number; held: boolean } | null>(null);
  const wheelAcc = useRef(0);
  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    drag.current = { y: e.clientY, held: false };
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    // (it takes the pointer only once it's really a drag, so a click on a year still lands on it)
    if (!d.held && Math.abs(dy) > 4) { d.held = true; e.currentTarget.setPointerCapture(e.pointerId); }
    if (Math.abs(dy) >= ROW * 0.6) { step(dy > 0 ? 1 : -1); d.y = e.clientY; }
  };
  const up = () => { drag.current = null; };
  const onWheel = (e: RWheelEvent) => {
    wheelAcc.current += e.deltaY;
    if (Math.abs(wheelAcc.current) >= 40) { step(wheelAcc.current > 0 ? -1 : 1); wheelAcc.current = 0; }
  };
  const onKey = (e: RKeyboardEvent) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); step(1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); step(-1); }
    else if (e.key === 'Enter' && armed) { e.preventDefault(); onTravel(dest); }
  };
  // (later years above, earlier below, as on a counter that rolls up)
  const column = [...ERAS].reverse();

  return (
    <section className={`tm${armed ? ' is-armed' : ''}${hint ? ' is-hint' : ''}`} aria-label="Time machine">
      <span className="tm-hint" aria-hidden="true">Roll the year, then travel</span>
      <div className="tm-cell tm-now">
        <span className="tm-k">Present time</span>
        <span className="tm-v">{present}</span>
      </div>
      <div className="tm-cell tm-dest">
        <span className="tm-k">Destination</span>
        <span className="tm-v tm-md">{monthDay}</span>
        <span className="tm-look">{ERAS[dest].look}</span>
          <div
            className="tm-wheel"
            role="spinbutton"
            tabIndex={0}
            aria-label="Destination year"
            aria-valuemin={ERAS[0].year}
            aria-valuemax={ERAS[last].year}
            aria-valuenow={ERAS[dest].year}
            aria-valuetext={`${ERAS[dest].year}: ${ERAS[dest].look}`}
            onKeyDown={onKey}
            onWheel={onWheel}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            <button type="button" tabIndex={-1} className="tm-step is-up" aria-label="Later year" disabled={dest === last} onClick={() => step(1)}>
              <svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1 7 6 2l5 5" /></svg>
            </button>
            <div className="tm-drum">
              <div className="tm-col" style={{ transform: `translateY(${(1 - (last - dest)) * ROW}px)` } as CSSProperties}>
                {column.map((e) => {
                  const i = ERAS.indexOf(e);
                  return (
                    <span key={e.year} className={i === dest ? 'is-on' : ''} onClick={() => setDest(i)} aria-hidden="true">{e.year}</span>
                  );
                })}
              </div>
            </div>
            <button type="button" tabIndex={-1} className="tm-step is-down" aria-label="Earlier year" disabled={dest === 0} onClick={() => step(-1)}>
              <svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1l5 5 5-5" /></svg>
            </button>
            <span className="tm-knurl" aria-hidden="true" />
          </div>
      </div>
      <button type="button" className="tm-go" disabled={!armed || busy} onClick={() => onTravel(dest)}>
        <span className="tm-go-t">{armed ? 'Travel' : 'You’re here'}</span>
        <span className="tm-go-s">{armed ? `${Math.abs(years)} years ${years < 0 ? 'back' : 'ahead'}` : 'Roll the year'}</span>
      </button>
    </section>
  );
}

// ---------- travelling: the year rolls from one to the other while the screen tears ----------
function Warp({ from, to }: { from: number; to: number }) {
  const [shown, setShown] = useState(from);
  useEffect(() => {
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 700);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      setShown(Math.round(from + (to - from) * e));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [from, to]);
  return (
    <div className="tw-warp" aria-live="polite">
      <span className="tw-warp-y">{shown}</span>
      <span className="sr-only">Travelled to {to}</span>
    </div>
  );
}

function SkyWin({ sky, now, phase, time, scene }: { sky: OsSky; now: Date | null; phase: number; time: string; scene: string }) {
  // sunrise and sunset there today, found by walking the day in five-minute steps from local midnight
  let rise = '', set = '';
  if (now) {
    const p = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23', timeZone: sky.timeZone }).formatToParts(now);
    const g = (k: string) => Number(p.find((x) => x.type === k)?.value ?? 0);
    const midnight = now.getTime() - (g('hour') * 3600 + g('minute') * 60 + g('second')) * 1000;
    const hm = (t: number) => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: sky.timeZone }).format(new Date(t));
    let prev = sunElevation(new Date(midnight), sky.lat, sky.lon);
    for (let t = midnight + 300000; t <= midnight + 86400000; t += 300000) {
      const e = sunElevation(new Date(t), sky.lat, sky.lon);
      if (prev < 0 && e >= 0 && !rise) rise = hm(t);
      if (prev >= 0 && e < 0 && !set) set = hm(t);
      prev = e;
    }
  }
  return (
    <div className="tw-sky-win">
      <div className="tw-pic tw-sky-pic" style={{ backgroundImage: `url(${scene})` } as CSSProperties} role="img" aria-label={`The sky over ${sky.place} now: ${PHASES[Math.min(3, Math.round(phase))].toLowerCase()}`} />
      <p className="tw-sky-time">{time}</p>
      <ul className="tw-lines">
        <li><span>Now</span>{PHASES[Math.min(3, Math.round(phase))]}</li>
        {sky.weather && <li><span>Weather</span>{sky.weather.temp}°{sky.weather.words ? `, ${sky.weather.words}` : ''}</li>}
        <li><span>Sunrise</span>{rise || '—'}</li>
        <li><span>Sunset</span>{set || '—'}</li>
      </ul>
    </div>
  );
}

function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const t = () => setNow(new Date());
    t();
    const i = window.setInterval(t, 15000);
    return () => window.clearInterval(i);
  }, []);
  return now;
}

// ---------- the icons: one drawing each, coloured by the era (timeos.css: --ic-*) ----------
const Folder = () => (
  <svg viewBox="0 0 48 40"><path className="ic-back" d="M3 7a3 3 0 0 1 3-3h12l4 4h20a3 3 0 0 1 3 3v3H3Z" /><path className="ic-main" d="M3 12h42v22a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3Z" /></svg>
);
const Doc = ({ pdf = false }: { pdf?: boolean }) => (
  <svg viewBox="0 0 48 48">
    <path className="ic-paper" d="M11 3h19l9 9v31a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" /><path className="ic-fold" d="M30 3v9h9" />
    {pdf ? <rect className="ic-accent" x="14" y="28" width="20" height="9" rx="1" /> : <path className="ic-lines" d="M15 20h18M15 26h18M15 32h12" />}
  </svg>
);
const Mail = () => (
  <svg viewBox="0 0 48 40"><rect className="ic-paper" x="4" y="7" width="40" height="27" rx="2" /><path className="ic-fold" d="m5 9 19 14L43 9" /></svg>
);
const SunIcon = () => (
  <svg viewBox="0 0 48 48"><circle className="ic-sun" cx="24" cy="24" r="9" /><path className="ic-rays" d="M24 5v6M24 37v6M5 24h6M37 24h6M10.6 10.6l4.2 4.2M33.2 33.2l4.2 4.2M10.6 37.4l4.2-4.2M33.2 14.8l4.2-4.2" /></svg>
);
