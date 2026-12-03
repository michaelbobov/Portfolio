import Opening from './components/Opening'
import SelectedWork from './components/SelectedWork'
import WaterRipple from './components/WaterRipple'
import Reflection from './components/Reflection'

export default function Home() {
  return (
    <>
      <noscript>
        <style>{'.experience .project, .experience .opening-copy > *, .experience .line, .experience .lede { opacity: 1 !important; transform: none !important; animation: none !important; }'}</style>
      </noscript>
      <a className="skip-link" href="#work">Skip to selected work</a>
      <Opening>
        <WaterRipple />
        <header className="site-header" id="top">
          <a className="identity" href="#top" aria-label="Michael Bobov">MB.</a>
          <nav aria-label="Main navigation">
            <Reflection />
            <a className="text-link" href="#work">Work</a>
            <a className="resume-link" href="/Michael%20Bobov%20-%20Product%20Designer.pdf">
              Résumé
              <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                <path d="M3.5 12.5 12 4M4.5 4h7.6v7.6" />
              </svg>
            </a>
          </nav>
        </header>
        <main className="landing">
          <div className="opening">
            <div className="opening-copy">
              <p className="overline">Product designer</p>
              <h1 id="intro">
                <span className="line" data-ink="Michael Bobov"><span>Michael Bobov</span></span>
              </h1>
              <p className="lede">I design and build products, from research to front end.</p>
            </div>
          </div>
          <SelectedWork />
        </main>
      </Opening>
      <footer className="site-footer">
        <span>Michael Bobov <span className="footer-divider">/</span> Product Designer</span>
        <a className="text-link" href="mailto:michaelbobov@gmail.com">Get in touch</a>
      </footer>
    </>
  )
}
