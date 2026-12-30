// Hands the site's own Position U queries and scoring text to scripts/build_seo_pages.py, so the static
// pages for search engines rank schools exactly the way the live site does.
//   node web/scripts/seo-queries.mjs          -> {"current": <SQL for the default season>}
//   node web/scripts/seo-queries.mjs 2026     -> {"positions": [...one ranking query per position...], "home": <SQL>}
import {
  LEADER_POSITIONS, LEADER_COLUMNS, PPR_POSITIONS, SCORING_NOTES, buildLeaderQuery, currentSeasonSql, normalizeLeaders,
  columnLabel, columnDecimals, buildHomeQuery,
} from '../src/lib/leaders.js';

const season = process.argv[2];
if (!season) {
  console.log(JSON.stringify({ current: currentSeasonSql }));
} else {
  const base = {
    selections: [], status: 'active', season, seasonType: 'REG', nflConf: 'ALL', division: 'ALL', team: 'ALL',
    stat: 'fantasy', scoring: 'ppr', measure: 'total', group: 'school', limitConf: 'ALL',
  };
  console.log(JSON.stringify({
    home: buildHomeQuery(season),
    positions: LEADER_POSITIONS.map((p) => ({
      ...p,
      columns: [...LEADER_COLUMNS[p.v], 'players'].map((c) => ({
        key: c, label: columnLabel({ pos: p.v, scoring: 'ppr' }, c), decimals: columnDecimals(c),
      })),
      ppr: PPR_POSITIONS.includes(p.v),
      note: SCORING_NOTES[p.side],
      sql: buildLeaderQuery(normalizeLeaders({ ...base, pos: p.v })),
    })),
  }));
}
