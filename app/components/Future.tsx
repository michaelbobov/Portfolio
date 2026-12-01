'use client';

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { EMAIL, RESUME } from '@/app/components/Site';
import Timeline from '@/app/components/Timeline';
import type { OsProject, OsSide } from '@/app/components/TimeOS';
import { FUTURE_ERA } from '@/app/data/eras';
import { newsreader, silkscreen } from '@/app/components/fonts';

// 2035, the time machine's one year ahead: an adaptive interface. Almost nothing at first, just "What are you
// curious about?". What you ask decides the layout, what comes first and how much there is: a minute's
// overview, the things he's built with AI, how he works, one project, or how to reach him. And it answers to
// attention: what the pointer rests on (a stand-in for gaze, for now) comes into focus while the rest goes
// quieter, and after a moment says more; a click is still what opens anything. The asking is matched here, in
// the browser, by keywords: nothing is sent anywhere. Styles: future.css.

const LINKEDIN = 'https://www.linkedin.com/in/michael-bobov-94b61b202/';
type Intent =
  | { kind: 'brief'; asked: string; unsure?: boolean }
  | { kind: 'ai'; asked: string }
  | { kind: 'approach'; asked: string }
  | { kind: 'project'; asked: string; id: string }
  | { kind: 'contact'; asked: string };

const CHIPS = ['I have 60 seconds', 'Show me his AI experiments', 'How does he approach design?'];

function understand(raw: string): Intent {
  const asked = raw.trim();
  const q = asked.toLowerCase();
  if (/versum|dental|dentist|health|patient|marketplace/.test(q)) return { kind: 'project', asked, id: 'versum' };
  if (/inkling|mac app|notes?\b|to-?do|thoughts?/.test(q)) return { kind: 'project', asked, id: 'inkling' };
  if (/spotify|loop|music|song/.test(q)) return { kind: 'project', asked, id: 'spotify-loop' };
  if (/contact|e-?mail|hire|hiring|reach|talk|linkedin|r[ée]sum[ée]|\bcv\b|available/.test(q)) return { kind: 'contact', asked };
  if (/\bai\b|a\.i\.|machine learning|\bml\b|llm|model|claude|experiment|prototyp|build|code|coding|technical|engineer/.test(q)) return { kind: 'ai', asked };
  if (/60|sixty|minute|quick|short|summary|tl;?dr|overview|best|strongest|recruit/.test(q)) return { kind: 'brief', asked };
  if (/approach|process|method|research|think|philosoph|why|how does he|how do you|design|who|about|background|story/.test(q)) return { kind: 'approach', asked };
  return { kind: 'brief', asked, unsure: true };
}

// ---------- attention: what's looked at (the pointer, for now) comes forward, and after a moment says more ----------
function useAttention() {
  const [on, setOn] = useState<string | null>(null);
  const [dwelt, setDwelt] = useState(false);
  const t = useRef(0);
  const look = (id: string | null) => {
    window.clearTimeout(t.current);
    setOn(id);
    setDwelt(false);
    if (id) t.current = window.setTimeout(() => setDwelt(true), 550);
  };
  useEffect(() => () => window.clearTimeout(t.current), []);
  const bind = (id: string) => ({
    // (attention follows a mouse; a finger's tap is a choice, not a glance)
    onPointerEnter: (e: { pointerType: string }) => { if (e.pointerType === 'mouse') look(id); },
    onPointerLeave: (e: { pointerType: string }) => { if (e.pointerType === 'mouse') look(null); },
    onFocus: () => look(id),
    onBlur: () => look(null),
    'data-attn': on === null ? undefined : on === id ? (dwelt ? 'dwelt' : 'on') : 'off',
  });
  return { bind, active: on !== null };
}

export default function Future({ projects, side, onTravel, onHome, initialAsk }: {
  projects: OsProject[]; side: OsSide[]; onTravel: (era: number) => void; onHome: () => void;
  /** a question asked on the homepage: 2035 opens already answering it */
  initialAsk?: string;
}) {
  const [intent, setIntent] = useState<Intent | null>(() => (initialAsk?.trim() ? understand(initialAsk) : null));
  const [text, setText] = useState('');
  const [tl, setTl] = useState(false);
  const [date, setDate] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const now = new Date();
    setDate(new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2035, now.getMonth(), now.getDate()))) + ', 2035');
    input.current?.focus({ preventScroll: true });
  }, []);
  // Esc: the timeline, then back to the question, then back to the homepage
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (tl) { setTl(false); return; }
      if (intent) { setIntent(null); return; }
      onHome();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tl, intent, onHome]);

  const ask = (s: string) => { if (s.trim()) { setIntent(understand(s)); setText(''); } };
  const submit = (e: FormEvent) => { e.preventDefault(); ask(text); };
  const again = () => { setIntent(null); window.setTimeout(() => input.current?.focus(), 0); };

  return (
    <div className={`fu ${newsreader.variable} ${silkscreen.variable}${intent ? ' has-intent' : ''}`} role="dialog" aria-modal="true" aria-label="2035: an adaptive portfolio">
      <div className="fu-glow" aria-hidden="true" />
      <header className="fu-top">
        <button type="button" className="fu-mb" onClick={onHome} aria-label="Back to the homepage, 2026">MB</button>
        <div className="fu-when">
          <button type="button" className="fu-date" aria-expanded={tl} aria-controls="fu-tl" onClick={() => setTl((v) => !v)}>
            {date}<span className="fu-dot" aria-hidden="true" />
          </button>
          {tl && <Timeline id="fu-tl" current={FUTURE_ERA} onPick={(i) => { setTl(false); onTravel(i); }} onClose={() => setTl(false)} />}
        </div>
      </header>

      <main className="fu-main">
        {!intent ? (
          <section className="fu-ask" aria-labelledby="fu-q">
            <h1 id="fu-q" className="fu-q">What are you curious about?</h1>
            <form className="fu-field" onSubmit={submit}>
              <input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about his work, how he works, anything" aria-labelledby="fu-q" />
              <button type="submit" aria-label="Ask" disabled={!text.trim()}>
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M11 5l5 5-5 5" /></svg>
              </button>
            </form>
            <ul className="fu-chips" aria-label="Or start with">
              {CHIPS.map((c) => <li key={c}><button type="button" onClick={() => ask(c)}>{c}</button></li>)}
            </ul>
            <p className="fu-cap">An interface shaped by your intentions.</p>
          </section>
        ) : (
          <section className="fu-answer" aria-live="polite" key={`${intent.kind}-${intent.asked}`}>
            <div className="fu-asked">
              <span className="fu-asked-k">You asked</span>
              <span className="fu-asked-q">“{intent.asked}”</span>
              <button type="button" onClick={again}>Ask something else</button>
            </div>
            {intent.kind === 'brief' && <Brief projects={projects} unsure={intent.unsure} />}
            {intent.kind === 'ai' && <Ai projects={projects} side={side} />}
            {intent.kind === 'approach' && <Approach projects={projects} />}
            {intent.kind === 'project' && <One p={projects.find((p) => p.id === intent.id) ?? projects[0]} />}
            {intent.kind === 'contact' && <Contact />}
          </section>
        )}
      </main>
    </div>
  );
}

// (each layout composes itself in order: what comes first arrives first)
const At = ({ n, children, className = '', ...rest }: { n: number; children: ReactNode; className?: string } & Record<string, unknown>) => (
  <div className={`fu-in ${className}`} style={{ '--n': n } as CSSProperties} {...rest}>{children}</div>
);

// ---------- "I have 60 seconds": three projects side by side, a line each, then how to reach him ----------
function Brief({ projects, unsure }: { projects: OsProject[]; unsure?: boolean }) {
  const { bind, active } = useAttention();
  return (
    <>
      <At n={0}><h2 className="fu-h">{unsure ? 'Not sure I followed, so here’s the short version.' : 'The short version.'}</h2><p className="fu-sub">Three projects, a line each. About a minute.</p></At>
      <div className={`fu-row3${active ? ' is-attending' : ''}`}>
        {projects.map((p, i) => (
          <At n={i + 1} key={p.id} className="fu-card" {...bind(p.id)}>
            <Link href={p.link} className="fu-card-a">
              <img src={p.poster} alt="" width={2100} height={900} loading="lazy" decoding="async" />
              <span className="fu-card-n">{p.name}</span>
              <span className="fu-card-m">{p.status} · {p.year}</span>
              <span className="fu-card-t">{p.outcome ?? p.headline}</span>
              <span className="fu-more">{p.summary}<b>Open the case study →</b></span>
            </Link>
          </At>
        ))}
      </div>
      <At n={4} className="fu-links">
        <a href={RESUME} target="_blank" rel="noopener noreferrer">Résumé ↗<span className="sr-only"> (PDF, opens in a new tab)</span></a>
        <a href={EMAIL}>Email</a>
        <a href={LINKEDIN} target="_blank" rel="noopener noreferrer">LinkedIn ↗<span className="sr-only"> (opens in a new tab)</span></a>
      </At>
    </>
  );
}

// ---------- "his AI experiments": the work itself first, moving, then the rest ----------
function Ai({ projects, side }: { projects: OsProject[]; side: OsSide[] }) {
  const { bind, active } = useAttention();
  const inkling = projects.find((p) => p.id === 'inkling');
  const more = side.filter((s) => s.id === 'ez-recipe' || s.id === 'skilltree');
  return (
    <>
      <At n={0}><h2 className="fu-h">Things he’s built with AI.</h2><p className="fu-sub">Working software, not mockups. Look at one to hear more.</p></At>
      <div className={`fu-media${active ? ' is-attending' : ''}`}>
        {inkling && (
          <At n={1} className="fu-card is-hero" {...bind('inkling')}>
            <Link href={inkling.link} className="fu-card-a">
              {inkling.video ? <Video src={inkling.video} poster={inkling.poster} label={inkling.label} /> : <img src={inkling.poster} alt="" />}
              <span className="fu-card-n">{inkling.name}</span>
              <span className="fu-card-m">{inkling.status} · {inkling.platform} · {inkling.year}</span>
              <span className="fu-card-t">{inkling.summary}</span>
              <span className="fu-more">{inkling.outcome}<b>Open the case study →</b></span>
            </Link>
          </At>
        )}
        {more.map((s, i) => (
          <At n={i + 2} key={s.id} className="fu-card" {...bind(s.id)}>
            <a className="fu-card-a" href={s.href} {...(s.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
              {s.shot && <img src={s.shot.src} alt="" width={s.shot.w} height={s.shot.h} loading="lazy" decoding="async" className="is-shot" />}
              <span className="fu-card-n">{s.name}</span>
              <span className="fu-card-m">{s.status ? `${s.status} · ` : ''}{s.tag}</span>
              <span className="fu-card-t">{s.line}</span>
              <span className="fu-more">{s.fact}<b>{s.cta ?? 'Open'} {s.external ? '↗' : '→'}</b></span>
            </a>
          </At>
        ))}
      </div>
    </>
  );
}

// ---------- "how does he approach design?": a reading column, his words first, then the work as evidence ----------
function Approach({ projects }: { projects: OsProject[] }) {
  const { bind, active } = useAttention();
  return (
    <div className="fu-read">
      <At n={0}><h2 className="fu-h">How he approaches design.</h2></At>
      <At n={1}>
        <blockquote className="fu-quote">
          “I like to think of design as a process of uncovering layers. What looks simple on the surface often has something much more interesting underneath.”
        </blockquote>
      </At>
      <At n={2}>
        <p>That’s how I approach design. I like understanding the people behind the problem, questioning assumptions, and finding ways to make complicated things feel intuitive.</p>
        <p>I’m also a builder at heart. Whether I’m prototyping new interactions, experimenting with AI, or building products like Versum Health, I love taking ideas beyond Figma and making them real.</p>
      </At>
      <At n={3}><p className="fu-k">In the work</p></At>
      <ol className={`fu-list${active ? ' is-attending' : ''}`}>
        {projects.map((p, i) => (
          <li key={p.id}>
            <At n={i + 4} className="fu-line" {...bind(p.id)}>
              <Link href={p.link} className="fu-line-a">
                <span className="fu-card-n">{p.name}</span>
                <span className="fu-card-t">{p.summary}</span>
                <span className="fu-more"><b>Read how it was made →</b></span>
              </Link>
            </At>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------- one project, asked for by name: it fills the screen ----------
function One({ p }: { p: OsProject }) {
  return (
    <div className="fu-one">
      <At n={0} className="fu-one-media">{p.video ? <Video src={p.video} poster={p.poster} label={p.label} /> : <img src={p.poster} alt="" />}</At>
      <At n={1}><h2 className="fu-h">{p.name}</h2><p className="fu-sub">{p.headline}</p></At>
      <At n={2}>
        <dl className="fu-facts">
          <div><dt>Role</dt><dd>{p.meta}</dd></div>
          <div><dt>Platform</dt><dd>{p.platform}</dd></div>
          <div><dt>Year</dt><dd>{p.year}</dd></div>
          <div><dt>Status</dt><dd>{p.status}</dd></div>
        </dl>
        <p>{p.summary}</p>
        <div className="fu-links">
          <Link href={p.link}>Open the case study →</Link>
          {p.live && <a href={p.live} target="_blank" rel="noopener noreferrer">Visit the live site ↗<span className="sr-only"> (opens in a new tab)</span></a>}
        </div>
      </At>
    </div>
  );
}

// ---------- how to reach him: nothing else on the screen ----------
function Contact() {
  return (
    <div className="fu-read">
      <At n={0}><h2 className="fu-h">Say hello.</h2><p className="fu-sub">I’m a product designer and builder. Write about a role, a project, or something you’re making.</p></At>
      <At n={1} className="fu-links is-big">
        <a href={EMAIL}>michaelbobov@gmail.com</a>
        <a href={LINKEDIN} target="_blank" rel="noopener noreferrer">LinkedIn ↗<span className="sr-only"> (opens in a new tab)</span></a>
        <a href={RESUME} target="_blank" rel="noopener noreferrer">Résumé ↗<span className="sr-only"> (PDF, opens in a new tab)</span></a>
      </At>
    </div>
  );
}

function Video({ src, poster, label }: { src: string; poster: string; label?: string }) {
  const [still, setStill] = useState(true);
  useEffect(() => { setStill(window.matchMedia('(prefers-reduced-motion: reduce)').matches); }, []);
  return still
    ? <img src={poster} alt={label ?? ''} />
    : <video src={src} poster={poster} muted loop playsInline autoPlay aria-label={label} />;
}
