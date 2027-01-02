import { SITE_NAME, KOFI_URL } from '../config.js';
import { Logo, Wordmark, CoffeeIcon } from './Brand.jsx';
import { fmtTime } from '../lib/time.js';

export default function Footer({ meta }) {
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <a href="#/" className="brand" aria-label={SITE_NAME}>
            <Logo size={26} />
            <Wordmark />
          </a>
          <p>College football alumni in the NFL, by school, position and conference.</p>
        </div>

        <nav className="footer-links" aria-label="Footer">
          <a href="#/stats">Stats</a>
          <a href="#/compare">Compare</a>
          <a href="#/u">Position U</a>
          <a href="/schools" data-track="schools">All schools</a>
          <a href="#/about">About / FAQ</a>
          <a className="footer-coffee" href={KOFI_URL} target="_blank" rel="noopener noreferrer">
            <CoffeeIcon size={16} /> Buy me a coffee
          </a>
        </nav>

        <div className="footer-fresh">
          <span><strong>Data as of</strong> {fmtTime(meta?.data_as_of)}</span>
          <span><strong>Last checked</strong> {fmtTime(meta?.last_checked)}</span>
          <span>Checked every 30 min on game days, nightly otherwise.</span>
        </div>
      </div>

      <div className="wrap footer-legal">
        <p>
          Stats from <a href="https://github.com/nflverse" target="_blank" rel="noopener noreferrer">nflverse</a>{' '}
          (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>) and{' '}
          <a href="https://collegefootballdata.com" target="_blank" rel="noopener noreferrer">CollegeFootballData.com</a>, with
          pre-1999 seasons from{' '}
          <a href="https://en.wikipedia.org" target="_blank" rel="noopener noreferrer">Wikipedia</a>{' '}
          (<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>).{' '}
          <a href="#/about">Full sources</a>.
          {' '}Not affiliated with or endorsed by the NFL, its teams, the NCAA or any college. Team and school names and
          colors are used only to identify them. Stats may lag official sources.
        </p>
        <p className="footer-legal-links">
          <a href="#/terms">Terms of Use</a> · <a href="#/privacy">Privacy</a> ·{' '}
          <a href="mailto:contact@bigleagueu.com">contact@bigleagueu.com</a>
        </p>
        <p>© {new Date().getFullYear()} {SITE_NAME}</p>
      </div>
    </footer>
  );
}
