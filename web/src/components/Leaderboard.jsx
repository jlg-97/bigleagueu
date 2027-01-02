import { fmt, dataNotes } from '../lib/stats.js';
import {
  TOP_N, SCORINGS, LEADER_COLUMNS, leaderPos, statName, columnLabel, columnDecimals, hasScoring, leaderUnderEach, SCORING_NOTES,
} from '../lib/leaders.js';
import SchoolLink, { useSchoolPage } from './SchoolLink.jsx';

// One cell: whole numbers for totals, one decimal per player (sacks always keep theirs).
const colDecimals = (f, c) => (c === 'players' ? 0 : f.measure === 'avg' ? Math.max(1, columnDecimals(c)) : columnDecimals(c));
const fmtCol = (f, c, v) => fmt(v, colDecimals(f, c));
// Round the way the table shows numbers, so a margin matches the numbers on screen (1,314 and 918 are 396 apart).
const shown = (f, c, v) => Math.round(Number(v) * 10 ** colDecimals(f, c)) / 10 ** colDecimals(f, c);
// "PPR points", "fantasy points", "receiving yards"
const unit = (f) => (hasScoring(f) ? statName(f) : statName(f).toLowerCase());

// "Ohio State is WRU" with the numbers behind it.
export function Verdict({ rows, f, colorFor }) {
  if (rows.length === 0 || rows[0][f.stat] == null) return null; // nothing to rank by
  const pos = leaderPos(f.pos);
  const [a, b] = rows;
  const key = f.stat;
  const tie = b && a[key] === b[key];
  const diff = b && b[key] != null ? shown(f, key, a[key]) - shown(f, key, b[key]) : null;
  const who = f.status === 'active' ? `active ${pos.noun}` : pos.noun;
  const when = f.season === 'career' ? ' over their NFL careers' : ` in ${f.season}${f.seasonType === 'POST' ? ' playoffs' : ''}`;
  const n = (v) => fmtCol(f, key, v);
  // "1,314 PPR points", but "875 points (0 PPR)" rather than "875 0 PPR points".
  const short = SCORINGS.find((x) => x.v === f.scoring)?.short;
  const amount = (v) => (hasScoring(f) && f.scoring !== 'ppr' ? `${n(v)} points (${short})` : `${n(v)} ${unit(f)}`);
  const more = (suffix = '') => (!b || diff == null ? '' : diff === 0 ? `, just ahead of ${b.name}${suffix}` : `, ${n(diff)} more than ${b.name}${suffix}`);

  const detail = f.stat === 'players'
    ? `${a.players} ${who}${when}${b ? `, ${diff} more than ${b.name}` : ''}.`
    : {
      total: `${amount(a[key])} from ${a.players} ${who}${when}${more()}.`,
      top3: `Its top 3 ${pos.noun} have ${amount(a[key])}${when}${more("'s top 3")}.`,
      avg: `${amount(a[key])} per player from ${a.players} ${who}${when}${more()}.`,
    }[f.measure];

  const each = leaderUnderEach(rows, f);
  const sweep = each && each.every((e) => e.name === a.name);
  const label = (r) => (f.group === 'conference' ? r.name : <SchoolLink name={r.name} />);

  return (
    <section className="verdict" aria-live="polite">
      <p className="verdict-head">
        {tie ? (
          <><span style={{ color: colorFor(a, 0) }}>{label(a)}</span> and <span style={{ color: colorFor(b, 1) }}>{label(b)}</span> are tied for {pos.u}</>
        ) : (
          <><span style={{ color: colorFor(a, 0) }}>{label(a)}</span> is {pos.u}</>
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

// Top schools (or conferences) for one position, every stat as a column. Tapping a column header ranks by it;
// tapping a row opens that school's page (or Compare, for conferences and the few schools without a page).
export default function Leaderboard({ rows, f, colorFor, onPick, set }) {
  const byConf = f.group === 'conference';
  const pageOf = useSchoolPage();
  const open = (name) => {
    const href = byConf ? null : pageOf(name);
    if (href) window.location.assign(href);
    else onPick(name);
  };
  const pos = leaderPos(f.pos);
  const cols = [...LEADER_COLUMNS[f.pos], 'players'];
  const max = Math.max(...rows.map((r) => r[f.stat] ?? 0), 0) || 1;

  if (rows.length === 0) return <p className="empty">No {byConf ? 'conferences' : 'schools'} match these filters.</p>;

  return (
    <section className="table-section" aria-label="Rankings">
      <div className="table-head">
        <h2>Top {Math.min(TOP_N, rows.length)} {byConf ? 'conferences' : 'schools'}</h2>
        <span className="hint">Select a column to rank by it, or a {byConf ? 'conference to compare it' : 'school to open its page'}</span>
      </div>
      {rows[0][f.stat] == null && (
        <p className="games-note">{statName(f)} aren&apos;t available for this season. Select another column to rank by.</p>
      )}
      <div className="table-scroll">
        <table className="t lb">
          <thead>
            <tr>
              <th scope="col" className="lb-rank">#</th>
              <th scope="col">{byConf ? 'Conference' : 'School'}</th>
              <th scope="col" className="lb-bar" aria-hidden="true"></th>
              {cols.map((c) => (
                <th key={c} scope="col" className={c === f.stat ? 'num-col ranked' : 'num-col'}
                  aria-sort={c === f.stat ? 'descending' : undefined}>
                  <button type="button" className="sort-btn" onClick={() => set({ stat: c })} data-track={`rank:${c}`}>
                    {columnLabel(f, c)}{c === f.stat ? ' ▼' : ''}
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
                <tr key={r.name} className="lb-row" onClick={() => open(r.name)} data-track="leader_row">
                  <td className="lb-rank">{i + 1}</td>
                  <th scope="row" className="has-school" style={{ '--sc': color }}>
                    {!byConf && pageOf(r.name) ? <SchoolLink name={r.name} className="lb-name" /> : (
                      <button type="button" className="lb-name" onClick={(e) => { e.stopPropagation(); onPick(r.name); }}>
                        {r.name}
                      </button>
                    )}
                    {!byConf && <small>{r.conference}</small>}
                  </th>
                  <td className="lb-bar" aria-hidden="true">
                    <div style={{ width: `${Math.max(0, (r[f.stat] ?? 0) / max) * 100}%`, background: color }} />
                  </td>
                  {cols.map((c) => (
                    <td key={c} className={c === f.stat ? 'num-col lb-value' : 'num-col muted-cell'}>{fmtCol(f, c, r[c])}</td>
                  ))}
                  {byConf && <td className="num-col muted-cell">{fmt(r.schools)}</td>}
                  <td className="lb-top">
                    {r.top_player}
                    <small>
                      {fmt(r.top_value, f.stat === 'fantasy' || f.stat === 'players' ? 1 : columnDecimals(f.stat))}
                      {byConf && <> · <SchoolLink name={r.top_school} /></>}
                    </small>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="footnote">
        {f.measure === 'top3' ? 'Each column counts only the best three players in that stat. '
          : f.measure === 'avg' ? 'Each column is per player. ' : ''}
        {SCORING_NOTES[pos.side]}
      </p>
      {pos.side === 'D' && dataNotes({ season: f.season, side: 'D' }).slice(0, 1).map((n) => (
        /^Tackles for loss/.test(n) && <p key={n} className="footnote">{n} Fantasy points from those seasons run low.</p>
      ))}
      {(f.season === 'career' || Number(f.season) < 1999) && (
        <p className="footnote">Some players who started before 1999 are missing their earlier seasons, so these
          totals can run a bit low. <a href="#/about">Details</a></p>
      )}
    </section>
  );
}
