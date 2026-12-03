import Opening from './components/Opening'
import SelectedWork from './components/SelectedWork'
import WaterRipple from './components/WaterRipple'
import Reflection from './components/Reflection'
import Experiments from './components/Experiments'
import Depths from './components/Depths'
import About from './components/About'

export default function Home() {
  return (
    <>
      <noscript>
        <style>{'.experience .project, .experience .opening-copy > *, .experience .line, .experience .lede { opacity: 1 !important; transform: none !important; animation: none !important; }'
          + ' .experience:has(#experiments:target) [data-surface-layer] { display: none; }'
          + ' .experience:has(#experiments:target) { --fg: #edf2f8; background: #07101f; }'
          + ' #experiments:target, #experiments:target * { visibility: visible !important; opacity: 1 !important; transform: none !important; }'
          + ' #about:target { display: block; position: static; margin: 24px auto; }'}</style>
      </noscript>
      <a className="skip-link" href="#work">Skip to selected work</a>
      <Opening>
        <WaterRipple />
        <header className="site-header" id="top">
          <a className="identity" href="#top" data-surface aria-label="Michael Bobov, back to the surface">MB.</a>
          <nav aria-label="Main navigation">
            <Reflection />
            <a className="text-link" href="#work" data-surface>Work</a>
            <a className="text-link" href="#experiments" data-dive>Experiments</a>
            <a className="text-link" href="#about" data-about aria-haspopup="dialog">About</a>
            <a className="resume-link" href="/Michael%20Bobov%20-%20Product%20Designer.pdf">
              Résumé
              <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                <path d="M3.5 12.5 12 4M4.5 4h7.6v7.6" />
              </svg>
            </a>
          </nav>
        </header>
        <main className="landing">
          <div className="surface" data-surface-layer>
            <div className="opening">
              <div className="opening-copy">
                <h1 id="intro">
                  <span className="line" data-ink="Michael Bobov"><span>Michael Bobov</span></span>
                </h1>
                <p className="lede">Product designer. Naturally curious.</p>
              </div>
            </div>
            <SelectedWork />
            <p className="dive">
              <span>Explore the unexplored.</span>
              <a href="#experiments" data-dive>Experiments <span aria-hidden="true">↓</span></a>
            </p>
          </div>
          <Experiments />
        </main>
        {/* A message in a bottle, drifting in the water: it opens the letter about him. */}
        <button type="button" className="bottle" data-bottle data-about aria-haspopup="dialog" aria-label="About me: open the message in the bottle">
          <span className="bottle-note" aria-hidden="true">You’ve got mail.</span>
        </button>
        <Depths />
      </Opening>
      <footer className="site-footer">
        <span>Michael Bobov <span className="footer-divider">/</span> Product Designer</span>
        <a className="text-link" href="mailto:michaelbobov@gmail.com">Get in touch</a>
      </footer>
      <About />
    </>
  )
}
