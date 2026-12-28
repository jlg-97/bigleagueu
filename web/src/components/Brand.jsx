import { SITE_NAME } from '../config.js';

// Bar-chart U: navy bars, scarlet tallest bar.
export function Logo({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <rect x="18" y="22" width="10" height="58" rx="2" fill="#1d3557" />
      <rect x="32" y="50" width="10" height="30" rx="2" fill="#1d3557" />
      <rect x="46" y="58" width="10" height="22" rx="2" fill="#1d3557" />
      <rect x="60" y="50" width="10" height="30" rx="2" fill="#1d3557" />
      <rect x="74" y="12" width="10" height="68" rx="2" fill="#BB0000" />
    </svg>
  );
}

export function Wordmark() {
  return <span>{SITE_NAME.replace(/ U$/, '')} <span className="u">U</span></span>;
}

export function CoffeeIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17 8h1a4 4 0 0 1 0 8h-1" /><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" /><path d="M6 2v2M10 2v2M14 2v2" />
    </svg>
  );
}
