import { fmt, STATS } from '../lib/stats.js';
import { STAT_NAMES, TOP_N, leaderPos } from '../lib/leaders.js';

// Top schools (or conferences) for one position. Tapping a row opens it in Compare.
export default function Leaderboard({ rows, f, colorFor, onPick }) {
  const byConf = f.group === 'conference';
  const decimals = STATS[f.stat].decimals ?? 0;
  const value = (r) => (f.measure === 'players' ? r.players : f.measure === 'avg' ? r.avg : r.total);
  const valueText = (r) => (f.measure === 'players' ? fmt(r.players) : fmt(value(r), f.measure === 'avg' ? Math.max(1, decimals) : decimals));
  const max = Math.max(...rows.map(value), 0) || 1;
  const pos = leaderPos(f.pos);
  const valueHead = f.measure === 'players' ? pos.v + 's' : f.measure === 'avg' ? `${STAT_NAMES[f.stat]} / player` : STAT_NAMES[f.stat];

  if (rows.length === 0) return <p className="empty">No {byConf ? 'conferences' : 'schools'} match these filters.</p>;

  return (
    <section className="table-section" aria-label="Leaderboard">
      <div className="table-head">
        <h2>Top {Math.min(TOP_N, rows.length)} {byConf ? 'conferences' : 'schools'}</h2>
        <span className="hint">Select a {byConf ? 'conference' : 'school'} to compare it</span>
      </div>
      <div className="table-scroll">
        <table className="t lb">
          <thead>
            <tr>
              <th scope="col" className="lb-rank">#</th>
              <th scope="col">{byConf ? 'Conference' : 'School'}</th>
              <th scope="col" className="lb-bar" aria-hidden="true"></th>
              <th scope="col" className="num-col">{valueHead}</th>
              <th scope="col" className="num-col">{f.measure === 'players' ? STAT_NAMES[f.stat] : `${pos.v}s`}</th>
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
                    <div style={{ width: `${(value(r) / max) * 100}%`, background: color }} />
                  </td>
                  <td className="num-col lb-value">{valueText(r)}</td>
                  <td className="num-col muted-cell">{f.measure === 'players' ? fmt(r.total, decimals) : fmt(r.players)}</td>
                  {byConf && <td className="num-col muted-cell">{fmt(r.schools)}</td>}
                  <td className="lb-top">
                    {r.top_player}
                    <small>{fmt(r.top_value, decimals)}{byConf ? ` · ${r.top_school}` : ''}</small>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {(f.season === 'career' || Number(f.season) < 1999) && (
        <p className="footnote">Some players who started before 1999 are missing their earlier seasons, so these
          totals can run a bit low. <a href="#/about">Details</a></p>
      )}
    </section>
  );
}
