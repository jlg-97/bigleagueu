import { useEffect, useState } from 'react';
import Picker from './Picker.jsx';
import { fmt } from '../lib/stats.js';
import { LEADER_POSITIONS, PPR_POSITIONS } from '../lib/leaders.js';
import { schoolColor } from '../lib/colors.js';
import SchoolLink, { useSchoolPage } from './SchoolLink.jsx';

// The school picked in "Find your school" lives in the link (#/?s=Ohio+State), so it can be shared.
const onHome = () => window.location.hash.replace(/^#\/?/, '').split('?')[0] === '';
const readPicked = () => new URLSearchParams(window.location.hash.split('?')[1] || '').get('s');
const ordinal = (n) => {
  const t = n % 100;
  return n + (t >= 11 && t <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
};

// Where one school stands at one position: its row (if any), place, and whether that place is shared.
function standing(rows, school) {
  const row = rows.find((r) => r.school === school);
  const scored = rows.filter((r) => r.total > 0).length;
  const place = row && row.total > 0 ? row.place : scored + 1; // every school with 0 points shares last
  const tied = row && row.total > 0 ? rows.filter((r) => r.place === place).length > 1 : true;
  return { row, place, tied };
}

// The front door (logo or bare bigleagueu.com): a school search and this season's top 3 at every position.
export default function Home({ rows, season, lookups, onPickSchool }) {
  const pageOf = useSchoolPage();
  const [picked, setPicked] = useState(readPicked);
  const byPos = (v) => rows?.filter((r) => r.pos === v) ?? [];
  // Saved cards carry their own colors, so they look right before the school list has loaded.
  const byColor = Object.fromEntries((rows ?? []).filter((r) => r.color).map((r) => [r.school, r.color]));
  const color = (school) => byColor[school] ?? schoolColor(lookups?.schoolColors[school]);

  // The logo link (#/) clears the pick; a shared link sets it.
  useEffect(() => {
    // Leaving for another page (like "See every X player") isn't a change of pick.
    const onHash = () => { if (onHome()) setPicked(readPicked()); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  // Ignore a link naming a school we don't have.
  useEffect(() => {
    if (picked && lookups && !lookups.schools.some((x) => x.name === picked)) setPicked(null);
  }, [picked, lookups]);

  useEffect(() => {
    const target = picked ? `#/?s=${encodeURIComponent(picked)}` : '#/';
    if (onHome() && window.location.hash !== target) window.history.replaceState(null, '', target);
  }, [picked]);

  // "Ohio State: 1st at WRU, 2nd at DLU…" for the positions where the school is top 3.
  const podium = picked && rows
    ? LEADER_POSITIONS.map((p) => ({ p, ...standing(byPos(p.v), picked) })).filter((x) => x.row && x.row.rk <= 3)
    : [];

  return (
    <>
      <section className="hero">
        <span className="lbl">College football alumni in the NFL</span>
        <h1>Which college really produces NFL talent?</h1>
        <p className="sub">NFL players, traced back to their colleges. Rank and compare schools by position, team and season.</p>
        <div className="hero-search">
          {!lookups && (
            <div className="field grow">
              <label className="lbl" htmlFor="picker-wait">Find your school</label>
              <div className="chips"><div className="combo">
                <input id="picker-wait" className="picker-input" placeholder="Loading schools…" disabled />
              </div></div>
            </div>
          )}
          {lookups && (
            <Picker selections={picked ? [{ kind: 'school', name: picked }] : []} colors={[color(picked)]}
              schools={lookups.schools} conferences={[]}
              label="Find your school" placeholder={picked ? 'Search another school' : 'Search a school'}
              onChange={(sels) => setPicked(sels.length ? sels[sels.length - 1].name : null)} />
          )}
        </div>
        {picked && rows && (
          <p className="picked-line">
            {podium.length
              ? <><SchoolLink name={picked} /> is top 3 at {podium.map((x, i) => (
                <span key={x.p.v}>{i ? ', ' : ''}<strong>{x.p.u}</strong> ({ordinal(x.row.rk)})</span>
              ))}.</>
              : <><SchoolLink name={picked} /> isn&apos;t top 3 at any position this season. Its rank at each one is below.</>}
            {' '}
            <button type="button" className="link-btn" onClick={() => onPickSchool({ kind: 'school', name: picked })}>
              See every {picked} player
            </button>
            {pageOf(picked) && (
              <>{' '}or <a className="link-btn" href={pageOf(picked)} data-track="school_page">open the {picked} page</a></>
            )}
          </p>
        )}
      </section>

      <section className="u-section" aria-labelledby="u-head">
        <div className="table-head">
          <h2 id="u-head">Position U right now</h2>
          <span className="hint">{season ? `${season} regular season · active players · fantasy points` : '\u00a0'}</span>
        </div>
        <div className="u-grid">
          {LEADER_POSITIONS.map((p) => {
            const list = byPos(p.v);
            const [first, ...rest] = list;
            const pts = PPR_POSITIONS.includes(p.v) ? 'PPR pts' : 'fantasy pts';
            const href = `#/u?pos=${p.v}`;
            const mine = picked && rows ? standing(list, picked) : null;
            const hl = (r) => (mine?.row && r && mine.row.school === r.school ? ' hl' : '');
            return (
              <div key={p.v} className="u-col">
                {/* The heading opens the shareable page (bigleagueu.com/wru); a tile opens its school's page. */}
                <a className="u-title" href={`/${p.u.toLowerCase()}`} data-track={`u_page:${p.v}`}>
                  <span className="u-abbr">{p.u}</span>
                  <span className="u-pos">{p.label}</span>
                </a>
                <a className={`u-card${hl(first)}`} href={(first && pageOf(first.school)) ?? href} data-track={`u_card:${p.v}`}
                  style={{ '--sc': first ? color(first.school) : 'var(--field)' }}>
                  {first ? (
                    <>
                      <strong className="u-winner" style={{ color: color(first.school) }}>{first.school}</strong>
                      <span className="u-pts">{fmt(first.total)} {pts} · {first.players} {p.noun}</span>
                      <span className="u-star">Top: {first.top_player}, {fmt(first.top_value)}</span>
                    </>
                  ) : (
                    <span className="u-pts">{rows ? 'No data yet' : 'Loading…'}</span>
                  )}
                </a>
                <div className="u-subs">
                  {[0, 1].map((i) => {
                    const r = rest[i];
                    return r ? (
                      <a key={i} className={`u-sub${hl(r)}`} href={pageOf(r.school) ?? href} style={{ '--sc': color(r.school) }}
                        title={`${i + 2}. ${r.school}: ${fmt(r.total)} ${pts}`}>
                        <span className="u-sub-name" style={{ color: color(r.school) }}>{i + 2}. {r.school}</span>
                        <span className="u-sub-pts">{fmt(r.total)} pts</span>
                      </a>
                    ) : <span key={i} className="u-sub empty-sub" aria-hidden="true" />;
                  })}
                </div>
                {mine && !(mine.row && mine.row.rk <= 3) && (
                  <a className="u-mine" href={pageOf(picked) ?? href} style={{ '--sc': color(picked) }}>
                    <span className="u-mine-name">{mine.tied ? 'T-' : ''}{mine.place}. {picked}</span>
                    <span className="u-mine-pts">
                      {fmt(mine.row?.total ?? 0)} pts
                      {mine.row?.total > 0 ? ` · Top: ${mine.row.top_player}, ${fmt(mine.row.top_value)}`
                        : mine.row ? ` · ${mine.row.players} ${p.noun}, no points yet` : ` · No active ${p.noun}`}
                    </span>
                  </a>
                )}
              </div>
            );
          })}
        </div>
        <p className="footnote">
          Fantasy points use common scoring (PPR on offense). <a href="#/u">See the full rankings and other ways to count</a>.
        </p>
      </section>

      <section className="home-links" aria-label="More ways to explore">
        <a className="home-link" href="#/stats">
          <strong>Stats<span className="arr" aria-hidden="true">→</span></strong>
          <span>NFL players and their colleges, with filters for position, team and season.</span>
        </a>
        <a className="home-link" href="#/compare">
          <strong>Compare<span className="arr" aria-hidden="true">→</span></strong>
          <span>Put up to four schools or conferences side by side.</span>
        </a>
        <a className="home-link" href="/schools" data-track="schools">
          <strong>Schools<span className="arr" aria-hidden="true">→</span></strong>
          <span>A page for each school: active NFL players, position ranks and career leaders.</span>
        </a>
      </section>
    </>
  );
}
