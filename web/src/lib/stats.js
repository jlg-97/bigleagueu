// What to show for each side of the ball and position, and the SQL that fetches it.
import { lit } from './sql.js';

export const POSITIONS = {
  O: [
    { v: 'ALL', label: 'All offense' },
    { v: 'QB', label: 'Quarterbacks' },
    { v: 'RB', label: 'Running backs' },
    { v: 'WR', label: 'Wide receivers' },
    { v: 'TE', label: 'Tight ends' },
    { v: 'OL', label: 'Offensive line' },
  ],
  D: [
    { v: 'ALL', label: 'All defense' },
    { v: 'DL', label: 'Defensive line' },
    { v: 'LB', label: 'Linebackers' },
    { v: 'DB', label: 'Defensive backs' },
  ],
};

// Two stats added together. A season can have one and not the other (a receiver's pre-1999 rushing is often blank),
// so a blank side counts as 0. Blank only when both sides are blank.
const eitherSum = (a, b) => `sum(coalesce(f.${a} + f.${b}, f.${a}, f.${b}))`;

// Every stat the site can show: SQL to compute it per player, column label, decimals.
export const STATS = {
  games: { label: 'GP', sql: 'sum(f.games)' },
  completions: { label: 'Cmp', sql: 'sum(f.completions)' },
  pass_attempts: { label: 'Att', sql: 'sum(f.pass_attempts)' },
  passing_yards: { label: 'Pass Yds', card: 'Passing yards', sql: 'sum(f.passing_yards)' },
  passing_tds: { label: 'Pass TD', card: 'Passing TDs', sql: 'sum(f.passing_tds)' },
  interceptions_thrown: { label: 'INT', sql: 'sum(f.interceptions_thrown)' },
  carries: { label: 'Car', sql: 'sum(f.carries)' },
  rushing_yards: { label: 'Rush Yds', card: 'Rushing yards', sql: 'sum(f.rushing_yards)' },
  rushing_tds: { label: 'Rush TD', card: 'Rushing TDs', sql: 'sum(f.rushing_tds)' },
  targets: { label: 'Tgt', sql: 'sum(f.targets)' },
  receptions: { label: 'Rec', sql: 'sum(f.receptions)' },
  receiving_yards: { label: 'Rec Yds', card: 'Receiving yards', sql: 'sum(f.receiving_yards)' },
  rec_ypg: { label: 'Yds/G', sql: 'sum(f.receiving_yards) / nullif(sum(f.games), 0)', decimals: 1, noTotal: true },
  receiving_tds: { label: 'Rec TD', card: 'Receiving TDs', sql: 'sum(f.receiving_tds)' },
  scrimmage_yards: { label: 'Scrim Yds', card: 'Scrimmage yards', sql: eitherSum('rushing_yards', 'receiving_yards') },
  scrimmage_tds: { label: 'Scrim TD', card: 'Scrimmage TDs', sql: eitherSum('rushing_tds', 'receiving_tds') },
  total_tackles: { label: 'Tkl', card: 'Tackles', sql: 'sum(f.total_tackles)' },
  tackles_for_loss: { label: 'TFL', sql: 'sum(f.tackles_for_loss)' },
  sacks: { label: 'Sacks', card: 'Sacks', sql: 'sum(f.sacks)', decimals: 1 },
  qb_hits: { label: 'QB Hits', sql: 'sum(f.qb_hits)' },
  interceptions: { label: 'INT', card: 'Interceptions', sql: 'sum(f.interceptions)' },
  passes_defended: { label: 'PD', sql: 'sum(f.passes_defended)' },
  forced_fumbles: { label: 'FF', sql: 'sum(f.forced_fumbles)' },
};

// Raw columns in fct_player_season that the stats above are built from.
const BASE_COLS = [
  'games', 'completions', 'pass_attempts', 'passing_yards', 'passing_tds', 'interceptions_thrown',
  'carries', 'rushing_yards', 'rushing_tds', 'targets', 'receptions', 'receiving_yards', 'receiving_tds',
  'total_tackles', 'tackles_for_loss', 'sacks', 'qb_hits', 'interceptions', 'passes_defended', 'forced_fumbles',
  'solo_tackles', 'assisted_tackles', 'defensive_tds',
];

// Which games count: regular season only (the default, like official career totals), full season
// (regular season + playoffs), or playoffs only.
export const SEASON_TYPES = [
  { v: 'REG', label: 'Regular season' },
  { v: 'ALL', label: 'Full season' },
  { v: 'POST', label: 'Playoffs' },
];

const DEF_COLS = ['games', 'total_tackles', 'tackles_for_loss', 'sacks', 'qb_hits', 'interceptions', 'passes_defended', 'forced_fumbles'];
const REC_COLS = ['games', 'targets', 'receptions', 'receiving_yards', 'rec_ypg', 'receiving_tds'];

// Table columns, head-to-head cards, and the milestone (e.g. 1,000-yard seasons) per view.
const VIEWS = {
  'O:ALL': { cols: ['games', 'passing_yards', 'rushing_yards', 'receiving_yards', 'scrimmage_tds'], cards: ['scrimmage_yards', 'scrimmage_tds'], milestone: null },
  'O:QB': { cols: ['games', 'completions', 'pass_attempts', 'passing_yards', 'passing_tds', 'interceptions_thrown', 'rushing_yards', 'rushing_tds'], cards: ['passing_yards', 'passing_tds'], milestone: { stat: 'passing_yards', min: 4000, label: '4,000-yard' } },
  'O:RB': { cols: ['games', 'carries', 'rushing_yards', 'rushing_tds', 'receptions', 'receiving_yards', 'receiving_tds'], cards: ['rushing_yards', 'rushing_tds'], milestone: { stat: 'rushing_yards', min: 1000, label: '1,000-yard' } },
  'O:WR': { cols: REC_COLS, cards: ['receiving_yards', 'receiving_tds'], milestone: { stat: 'receiving_yards', min: 1000, label: '1,000-yard' } },
  'O:TE': { cols: REC_COLS, cards: ['receiving_yards', 'receiving_tds'], milestone: { stat: 'receiving_yards', min: 1000, label: '1,000-yard' } },
  'O:OL': { cols: ['games'], cards: ['games', 'pro_bowls'], milestone: null },
  'D:ALL': { cols: DEF_COLS, cards: ['total_tackles', 'sacks'], milestone: null },
  'D:DL': { cols: DEF_COLS, cards: ['total_tackles', 'sacks'], milestone: { stat: 'sacks', min: 10, label: '10-sack' } },
  'D:LB': { cols: DEF_COLS, cards: ['total_tackles', 'sacks'], milestone: { stat: 'total_tackles', min: 100, label: '100-tackle' } },
  'D:DB': { cols: DEF_COLS, cards: ['total_tackles', 'interceptions'], milestone: { stat: 'interceptions', min: 5, label: '5-interception' } },
};
STATS.games.card = 'Games played';

export const getView = (side, pos) => VIEWS[`${side}:${pos}`] || VIEWS[`${side}:ALL`];

// One row per player and season for the chosen season(s) and games (regular season, playoffs or both),
// so milestones like 1,000-yard seasons count only the games chosen.
export function bySeasonSql(f) {
  const conds = [];
  if (f.season !== 'career') conds.push(`season = ${Number(f.season)}`);
  if (f.seasonType === 'REG' || f.seasonType === 'POST') conds.push(`season_type = ${lit(f.seasonType)}`);
  return `
  select
    player_id,
    season,
    arg_max(team, season_type = 'POST') as team,
    ${BASE_COLS.map((c) => `sum(${c}) as ${c}`).join(', ')}
  from fct_player_season
  ${conds.length ? `where ${conds.join(' and ')}` : ''}
  group by player_id, season`;
}

// Builds one query that returns a row per (selection, player).
// selections: [{kind:'school'|'conference', name}], empty = everyone.
export function buildQuery(f) {
  const view = getView(f.side, f.pos);
  const statNames = [...new Set([...view.cols, ...view.cards, ...(view.milestone ? [view.milestone.stat] : [])])].filter((s) => STATS[s]);
  const statSql = statNames.map((s) => `(${STATS[s].sql})::DOUBLE as ${s}`).join(',\n    ');

  const ms = view.milestone;
  const milestoneSql = ms
    ? `count(*) filter (where f.${ms.stat} >= ${ms.min})::INTEGER`
    : 'null::INTEGER';

  const sels = f.selections.length
    ? `values ${f.selections.map((s, i) => `(${i}, ${lit(s.kind)}, ${lit(s.name)})`).join(', ')}`
    : `values (-1, 'all', 'all')`;

  const where = [`p.side = ${lit(f.side)}`];
  if (f.pos !== 'ALL') where.push(`p.position_group = ${lit(f.pos)}`);
  if (f.status === 'active') where.push('p.is_active');
  if (f.teams) where.push(`s.team in (${f.teams.map(lit).join(', ')})`);

  return `
with by_season as (${bySeasonSql(f)}),
-- Teams a player suited up for in the chosen seasons, most games first ("MIN:188:12,PHI:64:4").
-- A season counts for the team he finished it with.
team_games as (
  select player_id, team, sum(games)::INTEGER as g, count(*)::INTEGER as n, max(season) as last
  from by_season
  where team is not null
  group by player_id, team
),
team_list as (
  select player_id, string_agg(team || ':' || g || ':' || n, ',' order by g desc, last desc) as team_games
  from team_games
  group by player_id
),
per_player as (
  select
    f.player_id,
    arg_max(f.team, f.season) as team,
    ${statSql},
    ${milestoneSql} as milestones
  from by_season f
  group by f.player_id
),
selections(idx, kind, name) as (${sels})
select
  sel.idx as sel_idx,
  p.player_id, p.player_name, p.position, p.college, p.college_conference,
  p.pro_bowls::INTEGER as pro_bowls,
  p.pre1999_status,
  tl.team_games,
  s.* exclude (player_id)
from per_player s
join dim_players p using (player_id)
left join team_list tl using (player_id)
join selections sel on
     sel.kind = 'all'
  or (sel.kind = 'school' and p.college = sel.name)
  or (sel.kind = 'conference' and p.college_conference = sel.name)
where ${where.join('\n  and ')}
`;
}

// What the data can't tell you for the chosen season (or a career that may span it).
export function dataNotes({ season, side, pos }) {
  const covers = (from, to) => season === 'career' || (Number(season) >= from && Number(season) <= to);
  const notes = [];
  if (side === 'D' && covers(2003, 2011)) {
    notes.push(`Tackles for loss aren't available for 2003 to 2011${covers(2003, 2005) ? ', or QB hits for 2003 to 2005' : ''}.`);
  }
  if (['WR', 'TE'].includes(pos) && covers(2003, 2008)) notes.push("Targets aren't available for 2003 to 2008.");
  if (covers(1999, 2012)) {
    notes.push(pos === 'OL'
      ? `Games for offensive linemen aren't available before 2013${season === 'career' ? ', so careers count 2013 on only' : ''}.`
      : 'For 1999 to 2012, GP counts only games where a player recorded a stat, so it can run low.');
  }
  return notes;
}

export const fmt = (v, decimals = 0) =>
  v == null || Number.isNaN(v) ? '–' : Number(v).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
