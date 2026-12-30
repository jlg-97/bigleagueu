import Picker from './Picker.jsx';
import { fmt } from '../lib/stats.js';
import { LEADER_POSITIONS, PPR_POSITIONS } from '../lib/leaders.js';
import { schoolColor } from '../lib/colors.js';

// The front door (logo or bare bigleagueu.com): a school search and this season's top 3 at every position.
export default function Home({ rows, season, lookups, onPickSchool }) {
  const byPos = (v) => rows?.filter((r) => r.pos === v) ?? [];
  const byColor = Object.fromEntries((rows ?? []).filter((r) => r.color).map((r) => [r.school, r.color]));
  // Saved cards carry their own colors, so they look right before the school list has loaded.
  const color = (school) => byColor[school] ?? schoolColor(lookups?.schoolColors[school]);

  return (
    <>
      <section className="hero">
        <span className="lbl">College football alumni in the NFL</span>
        <h1>Which college really produces NFL talent?</h1>
        <p className="sub">Every NFL player, traced back to his college. Rank and compare schools by position, team and season.</p>
        {lookups && (
          <div className="hero-search">
            <Picker selections={[]} colors={[]} schools={lookups.schools} conferences={lookups.conferences}
              label="Find your school" placeholder="Search a school or conference"
              onChange={(sels) => sels[0] && onPickSchool(sels[0])} />
          </div>
        )}
      </section>

      <section className="u-section" aria-labelledby="u-head">
        <div className="table-head">
          <h2 id="u-head">Position U right now</h2>
          <span className="hint">{season ? `${season} regular season · active players · fantasy points` : ''}</span>
        </div>
        <div className="u-grid">
          {LEADER_POSITIONS.map((p) => {
            const [first, ...rest] = byPos(p.v);
            const pts = PPR_POSITIONS.includes(p.v) ? 'PPR pts' : 'fantasy pts';
            const href = `#/u?pos=${p.v}`;
            return (
              <div key={p.v} className="u-col">
                {/* The heading opens the shareable page (bigleagueu.com/wru); the tiles open the interactive rankings. */}
                <a className="u-title" href={`/${p.u.toLowerCase()}`} data-track={`u_page:${p.v}`}>
                  <span className="u-abbr">{p.u}</span>
                  <span className="u-pos">{p.label}</span>
                </a>
                <a className="u-card" href={href} data-track={`u_card:${p.v}`}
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
                      <a key={i} className="u-sub" href={href} style={{ '--sc': color(r.school) }}
                        title={`${i + 2}. ${r.school}: ${fmt(r.total)} ${pts}`}>
                        <span className="u-sub-name" style={{ color: color(r.school) }}>{i + 2}. {r.school}</span>
                        <span className="u-sub-pts">{fmt(r.total)} pts</span>
                      </a>
                    ) : <span key={i} className="u-sub empty-sub" aria-hidden="true" />;
                  })}
                </div>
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
          <strong>Stats</strong>
          <span>Every NFL player and his college, with filters for position, team and season.</span>
        </a>
        <a className="home-link" href="#/compare">
          <strong>Compare</strong>
          <span>Put up to four schools or conferences side by side.</span>
        </a>
      </section>
    </>
  );
}
