import { fmt, STATS } from '../lib/stats.js';
import { TOP_N, leaderPos, statName, fantasyName, hasScoring, leaderUnderEach, SCORING_NOTES } from '../lib/leaders.js';

const VALUE = { total: (r) => r.total, top3: (r) => r.top3, avg: (r) => r.avg, players: (r) => r.players };
const decimalsFor = (f) => (f.stat === 'fantasy' ? 0 : STATS[f.stat].decimals ?? 0);
const fmtMeasure = (f, m, v) => (m === 'players' || m === 'fantasy' ? fmt(v) : fmt(v, m === 'avg' ? Math.max(1, decimalsFor(f)) : decimalsFor(f)));
// "PPR points", "fantasy points", "receiving yards"
const unit = (f) => (hasScoring(f) ? statName(f) : statName(f).toLowerCase());

// "Ohio State is WRU" with the numbers behind it.
export function Verdict({ rows, f, colorFor }) {
  if (rows.length === 0) return null;
  const pos = leaderPos(f.pos);
  const [a, b] = rows;
  const value = VALUE[f.measure] || VALUE.total;
  const tie = b && value(a) === value(b);
  const diff = b ? value(a) - value(b) : null;
  const who = f.status === 'active' ? `active ${pos.noun}` : pos.noun;
  const when = f.season === 'career' ? ' over their NFL careers' :` in ${f.season}${f.seasonType === 'POST' ? ' playoffs' : ''}`;
  const n = (v) => fmtMeasure(f, f.measure, v);

  const detail = {
    total: `${n(a.total)} ${unit(f)} from ${a.players} ${who}${when}${b ? `, ${n(diff)} more than ${b.name}` : ''}.`,
    top3: `Its top 3 ${pos.noun} have ${n(a.top3)} ${unit(f)}${when}${b ? `, ${n(diff)} more than ${b.name}'s top 3` : ''}.`,
    avg: `${n(a.avg)} ${unit(f)} per player from ${a.players} ${who}${when}${b ? `, ${n(diff)} more than ${b.name}` : ''}.`,
    players: `${a.players} ${who}${when}${b ? `, ${diff} more than ${b.name}` : ''}.`,
  }[f.measure];

  const each = leaderUnderEach(rows, f);
  const sweep = each && each.every((e) => e.name === a.name);

  return (
    <section className="verdict" aria-live="polite">
      <p className="verdict-head">
        {tie ? (
          <><span style={{ color: colorFor(a, 0) }}>{a.name}</span> and <span style={{ color: colorFor(b, 1) }}>{b.name}</span> are tied for {pos.u}</>
        ) : (
          <><span style={{ color: colorFor(a, 0) }}>{a.name}</span> is {pos.u}</>
        )}
      </p>
      {!tie && <p className="verdict-detail">{detail}</p>}
      {each && !tie && (
        <p className="verdict-formats">
          {sweep
            ? 'Leads in PPR, .5 PPR and 0 PPR scoring.'
            : `Leader by scoring: ${each.map((e) => `${e.scoring.short} ${e.name}`).join(' · ')}`}
        </p>
      )}
    </section>
  );
}

// Top schools (or conferences) for one position. Tapping a row opens it in Compare; tapping a column header
// ranks by that column.
export default function Leaderboard({ rows, f, colorFor, onPick, set }) {
  const byConf = f.group === 'conference';
  const value = VALUE[f.measure] || VALUE.total;
  const max = Math.max(...rows.map(value), 0) || 1;
  const pos = leaderPos(f.pos);
  // [column, header, filters that rank by it]. Per player stays under "More stats & filters" and only
  // shows as a column while it's the ranking.
  const cols = [
    ['total', statName(f), { measure: 'total' }],
    ['top3', 'Top 3', { measure: 'top3' }],
    f.measure === 'avg' && ['avg', 'Per player', { measure: 'avg' }],
    f.stat !== 'fantasy' && ['fantasy', fantasyName(f), { stat: 'fantasy', measure: 'total' }],
    ['players', `${pos.v}s`, { measure: 'players' }],
  ].filter(Boolean);
  const cls = (m) => (m === f.measure ? 'num-col lb-value' : 'num-col muted-cell');

  if (rows.length === 0) return <p className="empty">No {byConf ? 'conferences' : 'schools'} match these filters.</p>;

  return (
    <section className="table-section" aria-label="Rankings">
      <div className="table-head">
        <h2>Top {Math.min(TOP_N, rows.length)} {byConf ? 'conferences' : 'schools'}</h2>
        <span className="hint">Select a column to rank by it, or a {byConf ? 'conference' : 'school'} to compare it</span>
      </div>
      <div className="table-scroll">
        <table className="t lb">
          <thead>
            <tr>
              <th scope="col" className="lb-rank">#</th>
              <th scope="col">{byConf ? 'Conference' : 'School'}</th>
              <th scope="col" className="lb-bar" aria-hidden="true"></th>
              {cols.map(([m, label, patch]) => (
                <th key={m} scope="col" className={m === f.measure ? 'num-col ranked' : 'num-col'}
                  aria-sort={m === f.measure ? 'descending' : undefined}>
                  <button type="button" className="sort-btn" onClick={() => set(patch)} data-track={`rank:${m}`}>
                    {label}{m === f.measure ? ' ▼' : ''}
                  </button>
                </th>
              ))}
              {byConf && <th scope="col" className="num-col">Schools</th>}
              <th scope="col">Top player</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const color = colorFor(r, i);
              return (
                <tr key={r.name} className="lb-row" onClick={() => onPick(r.name)} data-track="leader_row">
                  <td className="lb-rank">{i + 1}</td>
                  <th scope="row" className="has-school" style={{ '--sc': color }}>
                    <button type="button" className="lb-name" onClick={(e) => { e.stopPropagation(); onPick(r.name); }}>
                      {r.name}
                    </button>
                    {!byConf && <small>{r.conference}</small>}
                  </th>
                  <td className="lb-bar" aria-hidden="true">
                    <div style={{ width: `${Math.max(0, value(r) / max) * 100}%`, background: color }} />
                  </td>
                  {cols.map(([m]) => <td key={m} className={cls(m)}>{fmtMeasure(f, m, r[m])}</td>)}
                  {byConf && <td className="num-col muted-cell">{fmt(r.schools)}</td>}
                  <td className="lb-top">
                    {r.top_player}
                    <small>{fmt(r.top_value, f.stat === 'fantasy' ? 1 : decimalsFor(f))}{byConf ? ` · ${r.top_school}` : ''}</small>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="footnote">{SCORING_NOTES[pos.side]}</p>
      {(f.season === 'career' || Number(f.season) < 1999) && (
        <p className="footnote">Some players who started before 1999 are missing their earlier seasons, so these
          totals can run a bit low. <a href="#/about">Details</a></p>
      )}
    </section>
  );
}
