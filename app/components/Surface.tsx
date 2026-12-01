'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import Link from 'next/link';
import { EMAIL, RESUME } from '@/app/components/Site';
import TimeOS, { type OsProject, type OsSide, type OsSky } from '@/app/components/TimeOS';
import Future from '@/app/components/Future';
import Timeline from '@/app/components/Timeline';
import { ERAS, FUTURE_ERA, NOW_ERA, eraOfYear } from '@/app/data/eras';

export type SurfaceWork = {
  id: string; name: string; headline: string; link: string; poster: string; video: string;
  status: string; year: string; platform: string;
};
type Where = { era: number; ask?: string } | null;

const LINKEDIN = 'https://www.linkedin.com/in/michael-bobov-94b61b202/';
const ASK_EXAMPLE = 'I have 60 seconds';
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// The homepage (app/page.tsx; styles: surface.css). A split stage: the reading column on the left, and on the
// right a fixed stage that plays the recording of whichever project you're on, so the real software is always
// in view. It is 2026 on the time machine: the date in the top bar opens the timeline, back to the desktops
// (TimeOS) or ahead to 2035 (Future), and the one field near the end asks what you're curious about and opens
// 2035 already answering it. All on this page; the address keeps a #os/<year>, so Back returns here.
export default function Surface({ work, projects, side, sky }: { work: SurfaceWork[]; projects: OsProject[]; side: OsSide[]; sky: OsSky }) {
  const [where, setWhere] = useState<Where>(null);
  const [leaving, setLeaving] = useState(false);
  const [back, setBack] = useState(false);
  const [tl, setTl] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const [date, setDate] = useState('');
  useEffect(() => {
    setDate(new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: sky.timeZone }).format(new Date()));
  }, [sky.timeZone]);

  // ---------- going: from here the page switches off like an old screen first; between other years, straight ----------
  const go = useCallback((era: number, ask?: string) => {
    setTl(false);
    if (ERAS[era].kind === 'web') {
      setWhere(null);
      setLeaving(false);
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
      if (!reduced()) { setBack(true); window.setTimeout(() => setBack(false), 650); }
      return;
    }
    const url = `#os/${ERAS[era].year}`;
    if (window.location.hash.startsWith('#os')) window.history.replaceState(window.history.state, '', url);
    else window.history.pushState(null, '', url);
    if (where || reduced()) { setWhere({ era, ask }); return; }
    root.current?.style.setProperty('transform-origin', `50% ${window.scrollY + window.innerHeight / 2}px`);
    setLeaving(true);
    window.setTimeout(() => setWhere({ era, ask }), 520);
  }, [where]);
  const home = useCallback(() => go(NOW_ERA), [go]);
  const onEra = useCallback((year: number) => window.history.replaceState(window.history.state, '', `#os/${year}`), []);

  useEffect(() => {
    const fromHash = () => {
      const m = /^#os(?:\/(\d{4}))?$/.exec(window.location.hash);
      const era = m ? (m[1] ? eraOfYear(Number(m[1])) : 1) : NOW_ERA;
      if (ERAS[era].kind === 'web') { setWhere(null); setLeaving(false); }
      else setWhere((cur) => (cur && ERAS[cur.era].kind === ERAS[era].kind ? cur : { era }));
    };
    fromHash();
    window.addEventListener('popstate', fromHash);
    return () => window.removeEventListener('popstate', fromHash);
  }, []);
  useEffect(() => { root.current?.toggleAttribute('inert', !!where); }, [where]);
  useEffect(() => {
    if (!tl) return;
    const off = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('.sf-when')) setTl(false); };
    window.addEventListener('pointerdown', off);
    return () => window.removeEventListener('pointerdown', off);
  }, [tl]);

  // ---------- entrances: each part rises once as it comes into view (content stays visible without script) ----------
  useEffect(() => {
    const els = root.current?.querySelectorAll<HTMLElement>('.rv');
    if (!els || reduced() || !('IntersectionObserver' in window)) { els?.forEach((e) => e.classList.add('is-in')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);

  // ---------- the one field: ask, and 2035 opens already answering ----------
  const [q, setQ] = useState('');
  // (pressed with nothing typed, it asks the example in the field)
  const ask = (e: FormEvent) => { e.preventDefault(); go(FUTURE_ERA, q.trim() || ASK_EXAMPLE); };
  const SUGGEST = ['I have 60 seconds', 'Show me his AI experiments', 'How does he approach design?'];
  // (the field's placeholder types out real questions it can answer, one after another; still with reduced motion)
  const typed = useTyped(['I have 60 seconds', 'What has he built with AI?', 'How does he approach design?', 'Tell me about Versum Health', 'How do I reach him?'], q === '');

  const kind = where ? ERAS[where.era].kind : 'web';

  return (
    <>
      <div ref={root} className={`sf${leaving ? ' is-leaving' : ''}${back ? ' is-back' : ''}`}>
        <header className="sf-top">
          <Link href="/" className="sf-mark" aria-label="Michael Bobov: home">MB</Link>
          <nav aria-label="Main" className="sf-nav">
            <Link href="/about">About</Link>
            <a href={RESUME} target="_blank" rel="noopener noreferrer">Résumé<span className="sr-only"> (PDF, opens in a new tab)</span></a>
            <div className="sf-when">
              <button type="button" className="sf-date" aria-expanded={tl} aria-controls="sf-tl" aria-label={`${date}. Travel through time`} onClick={() => setTl((v) => !v)}>
                <span>{date || ' '}</span>
                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5l3-3" /></svg>
              </button>
              {tl && <Timeline id="sf-tl" current={NOW_ERA} onPick={(i) => go(i)} onClose={() => setTl(false)} />}
            </div>
          </nav>
        </header>

        <main id="main-content" tabIndex={-1} className="focus:outline-none">
          {/* ---------- the main thing: who he is in a line, then ask ---------- */}
          <section className="sf-hero" aria-labelledby="sf-q">
            <p className="sf-who rv">
              <b>Michael Bobov</b> is a product designer exploring new ways to interact with technology, currently at the University of Washington, MHCI+D.
            </p>
            <h1 id="sf-q" className="sf-q rv" style={{ '--d': 1 } as CSSProperties}>What are you curious about?</h1>
            <form className="sf-field rv" style={{ '--d': 2 } as CSSProperties} onSubmit={ask}>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={typed || 'Ask anything about his work'} aria-labelledby="sf-q" />
              <button type="submit" aria-label="Ask">
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M11 5l5 5-5 5" /></svg>
              </button>
            </form>
            <ul className="sf-chips rv" style={{ '--d': 3 } as CSSProperties} aria-label="Or start with">
              {SUGGEST.map((c) => <li key={c}><button type="button" onClick={() => go(FUTURE_ERA, c)}>{c}</button></li>)}
            </ul>
          </section>

          {/* ---------- under it, the case studies ---------- */}
          <section className="sf-work" aria-labelledby="sf-work-h">
            <h2 id="sf-work-h" className="sf-h rv">Case studies</h2>
            <ul className="sf-list">
              {work.map((p, i) => (
                <li key={p.id} className="rv" style={{ '--d': i + 1 } as CSSProperties}>
                  <Case p={p} lead={i === 0} />
                </li>
              ))}
            </ul>
          </section>
        </main>

        {/* ---------------- the close: him, and every way on ---------------- */}
        <footer className="sf-foot">
          <img className="sf-foot-pic rv" src="/me.webp" alt="Michael Bobov" width={1254} height={1254} loading="lazy" decoding="async" />
          <div className="sf-foot-body rv" style={{ '--d': 1 } as CSSProperties}>
            <p className="sf-foot-name">Michael Bobov</p>
            <ul className="sf-links">
              <li><Link href="/about">About</Link></li>
              <li><a href={RESUME} target="_blank" rel="noopener noreferrer">Résumé<span className="sr-only"> (PDF, opens in a new tab)</span></a></li>
              <li><a href={EMAIL}>Email</a></li>
              <li><a href={LINKEDIN} target="_blank" rel="noopener noreferrer">LinkedIn<span className="sr-only"> (opens in a new tab)</span></a></li>
            </ul>
            <ul className="sf-links is-quiet">
              <li><button type="button" onClick={() => go(eraOfYear(1995))}>The 1995 desktop</button></li>
              <li><button type="button" onClick={() => go(FUTURE_ERA)}>The 2035 version</button></li>
            </ul>
          </div>
          <p className="sf-legal rv" style={{ '--d': 2 } as CSSProperties}>© 2026 · Seattle, WA</p>
        </footer>
      </div>
      {where && kind === 'desktop' && (
        <TimeOS key="os" start={{ era: where.era }} projects={projects} side={side} sky={sky} onExit={home} onEra={onEra} onGo={(i) => go(i)} />
      )}
      {where && kind === 'adaptive' && <Future projects={projects} side={side} onTravel={(i) => go(i)} onHome={home} initialAsk={where.ask} />}
    </>
  );
}

// ---------- one case study: its picture, which plays its recording on hover (on a phone, while it's on screen) ----------
function Case({ p, lead = false }: { p: SurfaceWork; lead?: boolean }) {
  const box = useRef<HTMLAnchorElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const [live, setLive] = useState(false);
  const [on, setOn] = useState(false);
  const [still, setStill] = useState(true);
  useEffect(() => { setStill(reduced()); }, []);
  // (phones have no hover, so each plays while it's in view; the first plays in view everywhere, to show they do)
  useEffect(() => {
    const el = box.current;
    if (!el || reduced() || (!lead && window.matchMedia('(hover: hover)').matches) || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([en]) => { setLive(true); setOn(en.isIntersecting); }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [lead]);
  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    if (on) v.play().catch(() => {}); else v.pause();
  }, [on, live]);
  const start = () => { if (still) return; setLive(true); setOn(true); };
  const stop = () => { if (!lead) setOn(false); };
  return (
    <Link ref={box} href={p.link} className={`sf-case${on ? ' is-on' : ''}`} onPointerEnter={start} onPointerLeave={stop} onFocus={start} onBlur={stop}>
      <span className="sf-reel">
        <img src={p.poster} alt="" width={2100} height={900} loading="lazy" decoding="async" />
        {live && !still && <video ref={vid} src={p.video} muted loop playsInline preload="auto" />}
      </span>
      <span className="sf-case-n">{p.name}</span>
      <span className="sf-case-l">{p.headline}</span>
      <span className="sf-case-m">{p.platform} · {p.status}, {p.year}</span>
    </Link>
  );
}

// ---------- a placeholder that types: each example is typed, held, erased, then the next ----------
function useTyped(lines: string[], running: boolean) {
  const [text, setText] = useState('');
  useEffect(() => {
    if (!running) return;
    if (reduced()) { setText('Ask anything about his work'); return; }
    let li = 0, ci = 0, dir = 1, t = 0;
    const tick = () => {
      const line = lines[li];
      ci += dir;
      setText(line.slice(0, ci));
      let wait = dir > 0 ? 55 + Math.random() * 45 : 22;
      if (dir > 0 && ci >= line.length) { dir = -1; wait = 1900; }
      else if (dir < 0 && ci <= 0) { dir = 1; li = (li + 1) % lines.length; wait = 380; }
      t = window.setTimeout(tick, wait);
    };
    t = window.setTimeout(tick, 900);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);
  return text;
}
