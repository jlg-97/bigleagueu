import { SITE_NAME, KOFI_URL } from '../config.js';
import { Logo, Wordmark, CoffeeIcon } from './Brand.jsx';
import { fmtTime, fmtShort } from '../lib/time.js';


export default function Header({ route, meta }) {
  const link = (r, label) => (
    <a href={`#/${r}`} className={route === r ? 'nav-link active' : 'nav-link'} aria-current={route === r ? 'page' : undefined}>
      {label}
    </a>
  );
  return (
    <header className="site-header">
      <div className="wrap header-row">
        <a href="#/stats" className="brand" aria-label={SITE_NAME}>
          <Logo />
          <Wordmark />
        </a>
        <nav aria-label="Main" className="nav">
          {link('stats', 'Stats')}
          {link('compare', 'Compare')}
          {link('leaders', 'Leaderboard')}
          {link('about', 'About / FAQ')}
        </nav>
        <div className="header-right">
          <div className="freshness">
            <span><strong>Data as of</strong> <span className="long">{fmtTime(meta?.data_as_of)}</span><span className="short">{fmtShort(meta?.data_as_of)}</span></span>
            <span><strong>Last checked</strong> <span className="long">{fmtTime(meta?.last_checked)}</span><span className="short">{fmtShort(meta?.last_checked)}</span></span>
          </div>
          <a className="coffee" href={KOFI_URL} target="_blank" rel="noopener noreferrer" aria-label="Buy me a coffee">
            <CoffeeIcon />
            <span className="coffee-text">Buy me coffee</span>
          </a>
        </div>
      </div>
    </header>
  );
}
