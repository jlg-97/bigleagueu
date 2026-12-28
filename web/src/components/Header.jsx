import { SITE_NAME, KOFI_URL } from '../config.js';
import { Logo, Wordmark, CoffeeIcon } from './Brand.jsx';
import { fmtTime } from '../lib/time.js';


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
          {link('about', 'About / FAQ')}
        </nav>
        <div className="header-right">
          <div className="freshness">
            <span><strong>Data as of</strong> {fmtTime(meta?.data_as_of)}</span>
            <span><strong>Last checked</strong> {fmtTime(meta?.last_checked)}</span>
          </div>
          <a className="coffee" href={KOFI_URL} target="_blank" rel="noopener noreferrer">
            <CoffeeIcon />
            Buy me a coffee
          </a>
        </div>
      </div>
    </header>
  );
}
