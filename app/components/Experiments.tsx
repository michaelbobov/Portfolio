import styles from './Experiments.module.css'

// Beneath the surface: what he builds on the side. Every line here is from the
// side-project tiles of the earlier site; nothing new is claimed.
type Experiment = {
  name: string
  status?: string
  tag: string
  line: string
  shots: { src: string; alt: string; w: number; h: number }[]
  cta: string
  href?: string
  external?: boolean
  download?: boolean
  /** Opens the letter in the bottle instead of a link */
  about?: boolean
}

const EXPERIMENTS: Experiment[] = [
  {
    name: 'EZ Recipe',
    status: 'Live',
    tag: 'Consumer AI app',
    line: 'Recipes from what’s already in your kitchen: answer six quick questions, add your ingredients, and AI writes a recipe that fits.',
    shots: [
      { src: '/ezrecipe-live-phone-home.jpg', w: 1170, h: 2532, alt: 'ezrecipe.app on a phone: “Your Preferences, Infinite Recipes”, a Start Cooking button and recipe cards.' },
      { src: '/ezrecipe-live-phone-categories.jpg', w: 1170, h: 2532, alt: 'ezrecipe.app on a phone: six food categories to cook from, from Italian Cuisine to Desserts.' },
    ],
    cta: 'Visit ezrecipe.app',
    href: 'https://ezrecipe.app',
    external: true,
  },
  {
    name: 'SkillTree',
    status: 'Pre-release',
    tag: 'VS Code extension',
    line: 'A map of your Claude Code skills that shows which ones Claude actually uses, with Claude’s recommendations for skills that would serve you better.',
    shots: [
      { src: '/side-projects/skilltree/tree-in-use.png', w: 2480, h: 1520, alt: 'The Skill Tree in VS Code sorted by last use, with recorded use counts on the skills Claude used.' },
    ],
    cta: 'Download for VS Code',
    href: '/downloads/skilltree-0.2.1.vsix',
    download: true,
  },
  {
    name: 'about.michaelbobov.com',
    tag: 'Web · Built with Cursor',
    line: 'A Windows 3.1 desktop with Minesweeper, SkiFree and a Doom-style shooter, a retro AI chat, a VHS player and eras to switch between.',
    shots: [
      { src: '/playground-about.jpg', w: 1600, h: 1000, alt: 'about.michaelbobov.com: a retro computer room with a beige CRT showing a Windows 3.1 desktop.' },
    ],
    cta: 'Open the desktop',
    href: 'https://about.michaelbobov.com/',
    external: true,
  },
  {
    name: 'The matryoshka',
    tag: 'Motion · 3D · three.js',
    line: 'Nesting dolls where each one is its drawing’s outline turned into a hollow, lacquered shell, so one really sits inside the next.',
    shots: [
      { src: '/matryoshka-opening.png', w: 1019, h: 570, alt: 'Four lacquered purple matryoshka dolls opening: the third has lifted its lid and the littlest is rising out of it.' },
    ],
    cta: 'Open the dolls',
    about: true,
  },
]

export default function Experiments() {
  return (
    <section id="experiments" className={`depths ${styles.depths}`} aria-labelledby="depths-title" tabIndex={-1}>
      <p className={styles.caption} aria-hidden="true">Curiosity goes deeper.</p>
      <div className={styles.head}>
        <a className={styles.back} href="#top" data-surface title="Come up for air.">
          <span aria-hidden="true">↑</span> Back to the surface
        </a>
        <p className={styles.kicker}>What if…?</p>
        <h2 id="depths-title" className={styles.title} tabIndex={-1}>Explore the unexplored.</h2>
        <p className={styles.lede}>Ideas, questions and things I build on the side.</p>
      </div>
      <ul className={styles.list}>
        {EXPERIMENTS.map((item, i) => {
          const inside = (
            <>
              <span className={`${styles.picture} ${item.shots.length > 1 ? styles.pair : ''}`}>
                {item.shots.map(shot => (
                  <img key={shot.src} src={shot.src} alt={shot.alt} width={shot.w} height={shot.h} loading="lazy" decoding="async" />
                ))}
              </span>
              <span className={styles.meta}>
                {item.status && <span className={styles.status}>{item.status}</span>}
                <span>{item.tag}</span>
              </span>
              <h3 className={styles.name}>{item.name}</h3>
              <p className={styles.line}>{item.line}</p>
              <span className={styles.cta}>
                {item.cta}
                <span aria-hidden="true">{item.download ? ' ↓' : item.about ? ' →' : ' ↗'}</span>
                {item.external && <span className="sr-only"> (opens in a new tab)</span>}
                {item.download && <span className="sr-only"> (.vsix file, 1 MB)</span>}
              </span>
            </>
          )
          return (
            <li key={item.name} className={styles.item} style={{ ['--i' as string]: i }}>
              {item.about ? (
                <button type="button" className={styles.card} data-about aria-haspopup="dialog">{inside}</button>
              ) : (
                <a className={styles.card} href={item.href} download={item.download || undefined}
                  target={item.external ? '_blank' : undefined} rel={item.external ? 'noopener noreferrer' : undefined}>
                  {inside}
                </a>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
