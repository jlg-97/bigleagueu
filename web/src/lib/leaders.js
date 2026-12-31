// Position U: rank schools (or conferences) by their NFL alumni at one position.
// The default ranking is fantasy points, using common fantasy football scoring.
import { lit } from './sql.js';
import { STATS, bySeasonSql } from './stats.js';

export const LEADER_POSITIONS = [
  { v: 'QB', side: 'O', label: 'Quarterbacks', u: 'QBU', noun: 'quarterbacks' },
  { v: 'RB', side: 'O', label: 'Running backs', u: 'RBU', noun: 'running backs' },
  { v: 'WR', side: 'O', label: 'Wide receivers', u: 'WRU', noun: 'receivers' },
  { v: 'TE', side: 'O', label: 'Tight ends', u: 'TEU', noun: 'tight ends' },
  { v: 'DL', side: 'D', label: 'Defensive line', u: 'DLU', noun: 'defensive linemen' },
  { v: 'LB', side: 'D', label: 'Linebackers', u: 'LBU', noun: 'linebackers' },
  { v: 'DB', side: 'D', label: 'Defensive backs', u: 'DBU', noun: 'defensive backs' },
];
export const leaderPos = (v) => LEADER_POSITIONS.find((p) => p.v === v);

// Points per catch. Only matters where catches do (RB, WR, TE), so only those positions get the toggle.
export const SCORINGS = [
  { v: 'ppr', label: 'PPR points', short: 'PPR', rec: 1 },
  { v: 'half', label: '.5 PPR points', short: '.5 PPR', rec: 0.5 },
  { v: 'std', label: '0 PPR points', short: '0 PPR', rec: 0 },
];
export const PPR_POSITIONS = ['RB', 'WR', 'TE'];
export const hasScoring = (f) => f.stat === 'fantasy' && PPR_POSITIONS.includes(f.pos);

// The columns each position shows, fantasy points first. Any column can be ranked by (tap its header).
export const LEADER_COLUMNS = {
  QB: ['fantasy', 'passing_yards', 'passing_tds', 'rushing_yards', 'rushing_tds'],
  RB: ['fantasy', 'rushing_yards', 'rushing_tds', 'receptions', 'receiving_yards', 'receiving_tds'],
  WR: ['fantasy', 'receiving_yards', 'receptions', 'receiving_tds'],
  TE: ['fantasy', 'receiving_yards', 'receptions', 'receiving_tds'],
  DL: ['fantasy', 'sacks', 'tackles_for_loss', 'qb_hits', 'total_tackles'],
  LB: ['fantasy', 'total_tackles', 'sacks', 'tackles_for_loss', 'interceptions'],
  DB: ['fantasy', 'interceptions', 'passes_defended', 'total_tackles', 'forced_fumbles'],
};
// Ranking by "players" means by how many NFL players a school has at the position.
export const rankable = (pos) => [...LEADER_COLUMNS[pos], 'players'];

export const STAT_NAMES = {
  fantasy: 'Fantasy points', players: 'Players',
  passing_yards: 'Passing yards', passing_tds: 'Passing TDs', rushing_yards: 'Rushing yards', rushing_tds: 'Rushing TDs',
  scrimmage_yards: 'Scrimmage yards', receiving_yards: 'Receiving yards', receiving_tds: 'Receiving TDs',
  receptions: 'Receptions', targets: 'Targets', sacks: 'Sacks', tackles_for_loss: 'Tackles for loss', qb_hits: 'QB hits',
  total_tackles: 'Tackles', interceptions: 'Interceptions', passes_defended: 'Passes defended', forced_fumbles: 'Forced fumbles',
};

// What fantasy points are called: "PPR points" on the toggle positions, "Fantasy points" elsewhere.
export const fantasyName = (f) =>
  PPR_POSITIONS.includes(f.pos) ? SCORINGS.find((s) => s.v === f.scoring).label : 'Fantasy points';
// What the ranked column is called.
export const statName = (f) => (f.stat === 'fantasy' ? fantasyName(f) : STAT_NAMES[f.stat]);
// Short column headers: "PPR pts", "Rec Yds", "WRs".
export const columnLabel = (f, c) =>
  c === 'fantasy' ? fantasyName(f).replace(' points', ' pts') : c === 'players' ? `${f.pos}s` : STATS[c].label;
export const columnDecimals = (c) => (c === 'fantasy' || c === 'players' ? 0 : STATS[c].decimals ?? 0);

// How each column adds up a school's players.
export const MEASURES = [
  { v: 'total', label: 'Total' },
  { v: 'top3', label: 'Top 3 players' },
  { v: 'avg', label: 'Per player' },
];
export const MIN_PLAYERS = 3; // "Per player" needs at least this many, so one star can't top the list
export const TOP_N = 25;

// Common fantasy football scoring. Fumbles, 2-point conversions, fumble recoveries and safeties aren't counted.
const c = (col) => `coalesce(sum(f.${col}), 0)`;
const offenseSql = (rec) => `(${rec} * ${c('receptions')}
    + 0.1 * (${c('receiving_yards')} + ${c('rushing_yards')}) + 6 * (${c('receiving_tds')} + ${c('rushing_tds')})
    + 0.04 * ${c('passing_yards')} + 4 * ${c('passing_tds')} - 2 * ${c('interceptions_thrown')})`;
const DEFENSE_SQL = `(1.5 * ${c('solo_tackles')} + 0.75 * ${c('assisted_tackles')} + 2 * ${c('tackles_for_loss')}
    + 4 * ${c('sacks')} + 4 * ${c('interceptions')} + 4 * ${c('forced_fumbles')} + 1.5 * ${c('passes_defended')}
    + 6 * ${c('defensive_tds')})`;
const recFor = (scoring) => (SCORINGS.find((s) => s.v === scoring) || SCORINGS[0]).rec;
export const pointsSql = (side, scoring = 'ppr') => (side === 'D' ? DEFENSE_SQL : offenseSql(recFor(scoring)));

export const SCORING_NOTES = {
  O: 'Scored with common fantasy football rules: 0.1 per rushing or receiving yard, 6 per rushing or receiving TD, '
    + '0.04 per passing yard, 4 per passing TD, -2 per interception, and 1, 0.5 or 0 per catch (PPR, .5 PPR, 0 PPR). '
    + "Fumbles and 2-point conversions aren't included.",
  D: 'Scored with common IDP fantasy rules: 1.5 per solo tackle, 0.75 per assisted tackle, 2 per tackle for loss, '
    + '4 per sack, 4 per interception, 4 per forced fumble, 1.5 per pass defended, 6 per TD. '
    + "Fumble recoveries and safeties aren't included.",
};

// Make filters consistent: a real position, a stat that fits it, and its side of the ball.
export function normalizeLeaders(f) {
  const pos = leaderPos(f.pos) ? f.pos : f.side === 'D' ? 'DL' : 'WR';
  // Older links ranked by number of players with by=players.
  const stat = f.measure === 'players' ? 'players' : f.stat;
  return {
    ...f,
    pos,
    side: leaderPos(pos).side,
    stat: rankable(pos).includes(stat) ? stat : 'fantasy',
    scoring: SCORINGS.some((s) => s.v === f.scoring) ? f.scoring : 'ppr',
    measure: MEASURES.some((m) => m.v === f.measure) ? f.measure : 'total',
    group: f.group === 'conference' ? 'conference' : 'school',
    selections: [],
  };
}

export function buildLeaderQuery(f) {
  const byConf = f.group === 'conference';
  const side = leaderPos(f.pos).side;
  const where = [`p.position_group = ${lit(f.pos)}`, "p.college <> 'Unknown'"];
  if (f.status === 'active') where.push('p.is_active');
  if (f.teams) where.push(`s.team in (${f.teams.map(lit).join(', ')})`);
  if (byConf) where.push(`p.college_conference is not null and p.college_conference <> 'Other'`);
  else if (f.limitConf && f.limitConf !== 'ALL') where.push(`p.college_conference = ${lit(f.limitConf)}`);

  const grp = byConf ? 'p.college_conference' : 'p.college';
  const cols = LEADER_COLUMNS[f.pos];
  // On the toggle positions, also score every format, to say whether the fantasy leader holds up under all three.
  const alts = PPR_POSITIONS.includes(f.pos) && f.stat === 'fantasy' ? SCORINGS.map((x) => `alt_${x.v}`) : [];
  // Stats nobody recorded that season stay blank, not 0.
  const colSql = (c) => (c === 'fantasy' ? pointsSql(side, f.scoring) : `(${STATS[c].sql})`);
  const altSql = (a) => pointsSql(side, a.slice(4));
  const all = [...cols, ...alts];
  // One number per column for each school: total, best three players, or per player.
  const measure = (c) => ({
    total: `sum(${c})`,
    top3: `sum(${c}) filter (where rn_${c} <= 3)`,
    avg: `sum(${c}) / count(*)`,
  }[f.measure] || `sum(${c})`);
  const sortCol = f.stat === 'players' ? 'players' : f.stat;
  const sortPlayer = f.stat === 'players' ? 'fantasy' : f.stat; // whose best player to show

  return `
with by_season as (${bySeasonSql(f)}),
per_player as (
  select f.player_id, arg_max(f.team, f.season) as team
    ${all.map((c) => `,\n    ${c.startsWith('alt_') ? altSql(c) : colSql(c)}::DOUBLE as ${c}`).join('')}
  from by_season f
  group by f.player_id
),
j as (
  select ${grp} as grp, p.player_name, p.college as school, p.college_conference as conference, s.*
    ${all.map((c) => `,\n    row_number() over (partition by ${grp} order by s.${c} desc nulls last) as rn_${c}`).join('')}
  from per_player s
  join dim_players p using (player_id)
  where ${where.join('\n    and ')}
),
g as (
  select
    grp as name,
    any_value(conference) as conference,
    count(*)::INTEGER as players,
    count(distinct school)::INTEGER as schools,
    arg_max(player_name, ${sortPlayer}) as top_player,
    arg_max(school, ${sortPlayer}) as top_school,
    max(${sortPlayer})::DOUBLE as top_value
    ${all.map((c) => `,\n    (${measure(c)})::DOUBLE as ${c}`).join('')}
  from j
  group by 1
)
select * from g
where ${f.measure === 'avg' ? `players >= ${MIN_PLAYERS}` : 'true'}
order by ${sortCol} desc nulls last, players desc, name
limit ${TOP_N}
`;
}

// Which scoring formats the leader also wins: compares rows under each format with the same measure.
export function leaderUnderEach(rows, f) {
  if (!hasScoring(f) || rows.length < 2) return null;
  return SCORINGS.map((s) => {
    const key = `alt_${s.v}`;
    const best = rows.reduce((a, b) => ((b[key] ?? -Infinity) > (a[key] ?? -Infinity) ? b : a));
    return { scoring: s, name: best.name };
  });
}

// Fantasy points can't build up before a season is a few weeks old, so early on the default
// season is the last full one. Returns the season Position U and the home page open on.
export const currentSeasonSql = `
with latest as (select max(season) as s from fct_player_season where season_type = 'REG')
select (case when (select max(games) from fct_player_season, latest
                   where season = latest.s and season_type = 'REG') >= 4
             then latest.s else latest.s - 1 end)::INTEGER as season
from latest`;

// Home page cards: every school at every position, by total fantasy points (PPR on offense) from active
// alumni, regular season. The cards show the top three; "Find your school" shows any school's place.
//   rk     order on the page (no ties)
//   place  rank with ties (1, 2, 2, 4); schools with 0 points share the last place
export function buildHomeQuery(season) {
  const positions = LEADER_POSITIONS.map((p) => lit(p.v)).join(', ');
  return `
with by_season as (${bySeasonSql({ season, seasonType: 'REG' })}),
pts as (
  select player_id, ${pointsSql('O', 'ppr')}::DOUBLE as off_pts, ${pointsSql('D')}::DOUBLE as def_pts
  from by_season f
  group by player_id
),
j as (
  select p.position_group as pos, p.college as school, p.player_name,
    case when p.side = 'D' then def_pts else off_pts end as v
  from pts
  join dim_players p using (player_id)
  where p.is_active and p.college <> 'Unknown' and p.position_group in (${positions})
),
g as (
  select pos, school, sum(v)::DOUBLE as total, count(*)::INTEGER as players,
    arg_max(player_name, v) as top_player, max(v)::DOUBLE as top_value
  from j
  group by pos, school
)
select *,
  row_number() over (partition by pos order by total desc, school) as rk,
  rank() over (partition by pos order by round(total, 1) desc) as place
from g
order by pos, rk
`;
}
