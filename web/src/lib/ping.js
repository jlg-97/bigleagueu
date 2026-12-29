// Cookie-free usage counts. Each event is one tiny request to our own domain (/api/p), answered by CloudFront
// with an empty 204 and written to its access logs; a weekly Lambda turns the logs into totals.
// Nothing is stored in the browser and no ID follows anyone between visits or pages.
//   view   a tab was opened         p=stats|compare|leaders|about|terms|privacy, r=referring site on arrival
//   time   seconds a tab was shown  p, s (skipped under 2s, capped at 30 min)
//   click  something was used       p, k (e.g. share, coffee, sort:receiving_yards, filter:season)
const ENDPOINT = '/api/p';
const enabled = typeof window !== 'undefined' && !/^(localhost|127\.|\[::1\])/.test(window.location.hostname);

let page = null;
let shownSince = null;
let sent = new Set(); // filters already counted for this page view (typing in a box isn't 20 clicks)

function send(params) {
  if (!enabled) return;
  const url = `${ENDPOINT}?${new URLSearchParams({ v: '1', ...params })}`;
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(url)) return;
    fetch(url, { method: 'POST', keepalive: true }).catch(() => {});
  } catch { /* counting must never break the site */ }
}

function flushTime() {
  if (!page || shownSince == null) return;
  const s = Math.round((Date.now() - shownSince) / 1000);
  shownSince = null;
  if (s >= 2) send({ t: 'time', p: page, s: String(Math.min(s, 1800)) });
}

// Call on every route change, including the first one.
export function pageView(next) {
  flushTime();
  const first = page === null;
  page = next;
  sent = new Set();
  shownSince = document.visibilityState === 'visible' ? Date.now() : null;
  const params = { t: 'view', p: next };
  if (first && document.referrer) {
    try {
      const host = new URL(document.referrer).hostname.replace(/^www\./, '');
      if (host && host !== window.location.hostname.replace(/^www\./, '')) params.r = host;
    } catch { /* no usable referrer */ }
  }
  send(params);
}

export function click(key) {
  if (page) send({ t: 'click', p: page, k: String(key).slice(0, 60) });
}

// A filter changed: count each kind once per page view.
export function filterChanged(keys) {
  for (const k of keys) {
    if (sent.has(k)) continue;
    sent.add(k);
    click(`filter:${k}`);
  }
}

if (enabled) {
  // Time on a tab counts only while it's on screen.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushTime();
    else if (page) shownSince = Date.now();
  });
  window.addEventListener('pagehide', flushTime);
  // Anything marked data-track="name" counts as a click, and so does any link to another site.
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('[data-track], a[href^="http"]');
    if (!el) return;
    if (el.dataset.track) click(el.dataset.track);
    else {
      try { click(`out:${new URL(el.href).hostname.replace(/^www\./, '')}`); } catch { /* ignore */ }
    }
  }, { capture: true });
}
