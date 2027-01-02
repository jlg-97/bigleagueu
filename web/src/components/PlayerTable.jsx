import { useMemo, useState, useEffect } from 'react';
import { STATS, fmt, dataNotes } from '../lib/stats.js';
import SchoolLink from './SchoolLink.jsx';

const PAGE = 100;
const TEXT_COLS = [
  { key: 'player_name', label: 'Player' },
  { key: 'position', label: 'Pos' },
  { key: 'college', label: 'College' },
  { key: 'top_team', label: 'Teams' },
];
const TOP_TEAMS = 3;

// "MIN:188:12,PHI:64:4" -> [{ team: 'MIN', games: 188, seasons: 12 }, ...], most games first.
const parseTeams = (s) =>
  (s ? String(s).split(',') : []).map((x) => {
    const [team, games, seasons] = x.split(':');
    return { team, games: Number(games), seasons: Number(seasons) };
  });

// Up to 3 teams by games played; tap to see games and seasons with each.
function TeamsCell({ teams, open, onToggle }) {
  if (teams.length === 0) return <td>–</td>;
  const top = teams.slice(0, TOP_TEAMS);
  const extra = teams.length - top.length;
  const codes = (
    <span className="team-codes">
      {top.map((t, i) => <span key={t.team} className={i === 0 ? 'team-main' : undefined}>{t.team}</span>)}
      {extra > 0 && <span className="team-extra">+{extra}</span>}
    </span>
  );
  if (teams.length === 1) return <td>{codes}</td>;
  return (
    <td className="teams-cell">
      <button type="button" className="teams-btn" aria-expanded={open} onClick={onToggle} data-track="teams"
        title={teams.map((t) => `${t.team}: ${t.games} games`).join(', ')}>
        {codes}
      </button>
      {open && (
        <ul className="team-list">
          {teams.map((t) => (
            <li key={t.team}>
              <strong>{t.team}</strong> {t.games} {t.games === 1 ? 'game' : 'games'}, {t.seasons}{' '}
              {t.seasons === 1 ? 'season' : 'seasons'}
            </li>
          ))}
        </ul>
      )}
    </td>
  );
}

export default function PlayerTable({ rows, view, colors, defaultSort, emptyText = 'No players match these filters.', coversPre1999 = false, loading = false, filters }) {
  const [sort, setSort] = useState({ key: defaultSort, dir: 'desc' });
  const [shown, setShown] = useState(PAGE);
  const [openTeams, setOpenTeams] = useState(null);
  useEffect(() => { setSort({ key: defaultSort, dir: 'desc' }); }, [defaultSort]);
  useEffect(() => { setShown(PAGE); }, [rows]);

  // A player can match two selections (e.g. Ohio State and Big Ten); list him once.
  const players = useMemo(() => {
    const seen = new Map();
    for (const r of rows) {
      if (seen.has(r.player_id)) continue;
      const teams = parseTeams(r.team_games);
      seen.set(r.player_id, { ...r, teams, top_team: teams[0]?.team ?? '' });
    }
    const list = [...seen.values()];
    const { key, dir } = sort;
    const sign = dir === 'asc' ? 1 : -1;
    return list.sort((a, b) => {
      const x = a[key], y = b[key];
      if (typeof x === 'string' || typeof y === 'string') return sign * String(x ?? '').localeCompare(String(y ?? ''));
      return sign * ((x ?? -Infinity) - (y ?? -Infinity));
    });
  }, [rows, sort]);

  const cols = [...TEXT_COLS, ...view.cols.map((k) => ({ key: k, label: STATS[k].label, num: true, decimals: STATS[k].decimals ?? 0 }))];

  const header = (c) => {
    const active = sort.key === c.key;
    const click = () =>
      setSort(active ? { key: c.key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: c.num ? 'desc' : 'asc' });
    return (
      <th key={c.key} scope="col" className={c.num ? 'num-col' : ''} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button type="button" className="sort-btn" onClick={click} data-track={`sort:${c.key}`}>
          {c.label} {active ? (sort.dir === 'asc' ? '▲' : '▼') : ''}
        </button>
      </th>
    );
  };

  return (
    <section className="table-section" aria-label="Player stats">
      <div className="table-head">
        <h2>{loading && players.length === 0 ? 'Players' : `${players.length.toLocaleString()} ${players.length === 1 ? 'player' : 'players'}`}</h2>
        <span className="hint">Select a column header to sort</span>
      </div>
      <div className="table-scroll">
        <table className="t">
          <thead><tr>{cols.map(header)}</tr></thead>
          <tbody>
            {players.slice(0, shown).map((r) => (
              <tr key={r.player_id}>
                <th
                  scope="row"
                  className={r.sel_idx >= 0 ? 'has-school' : undefined}
                  style={r.sel_idx >= 0 ? { '--sc': colors[r.sel_idx] } : undefined}
                >
                  {r.player_name}
                  {coversPre1999 && r.pre1999_status === 'missing' && (
                    <span className="dagger" title="Stats before 1999 aren't available for this player">†</span>
                  )}
                </th>
                <td>{r.position}</td>
                <td style={{ color: r.sel_idx >= 0 ? colors[r.sel_idx] : undefined, fontWeight: 600 }}><SchoolLink name={r.college} /></td>
                <TeamsCell teams={r.teams} open={openTeams === r.player_id}
                  onToggle={() => setOpenTeams(openTeams === r.player_id ? null : r.player_id)} />
                {view.cols.map((k) => <td key={k} className="num-col">{fmt(r[k], STATS[k].decimals ?? 0)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {players.length > shown && (
        <button type="button" className="more" onClick={() => setShown(shown + PAGE)}>
          Show {Math.min(PAGE, players.length - shown)} more
        </button>
      )}
      {players.length === 0 && <p className="empty">{loading ? 'Loading players…' : emptyText}</p>}
      {players.length > 0 && filters && dataNotes(filters).map((n) => <p key={n} className="footnote">{n}</p>)}
      {coversPre1999 && players.some((r) => r.pre1999_status === 'missing') && (
        <p className="footnote">† Stats before 1999 aren't available for this player, so totals include 1999 on only.{' '}
          <a href="#/about">Why?</a></p>
      )}
    </section>
  );
}
