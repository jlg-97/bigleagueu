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

// The stats each position can be ranked by. Fantasy points come first and are the default.
export const LEADER_STATS = {
  QB: ['fantasy', 'passing_yards', 'passing_tds', 'rushing_yards'],
  RB: ['fantasy', 'rushing_yards', 'rushing_tds', 'scrimmage_yards', 'receiving_yards'],
  WR: ['fantasy', 'receiving_yards', 'receiving_tds', 'receptions', 'targets'],
  TE: ['fantasy', 'receiving_yards', 'receiving_tds', 'receptions', 'targets'],
  DL: ['fantasy', 'sacks', 'tackles_for_loss', 'qb_hits', 'total_tackles'],
  LB: ['fantasy', 'total_tackles', 'sacks', 'tackles_for_loss', 'interceptions'],
  DB: ['fantasy', 'interceptions', 'passes_defended', 'total_tackles', 'forced_fumbles'],
};

export const STAT_NAMES = {
  fantasy: 'Fantasy points',
  passing_yards: 'Passing yards', passing_tds: 'Passing TDs', rushing_yards: 'Rushing yards', rushing_tds: 'Rushing TDs',
  scrimmage_yards: 'Scrimmage yards', receiving_yards: 'Receiving yards', receiving_tds: 'Receiving TDs',
  receptions: 'Receptions', targets: 'Targets', sacks: 'Sacks', tackles_for_loss: 'Tackles for loss', qb_hits: 'QB hits',
  total_tackles: 'Tackles', interceptions: 'Interceptions', passes_defended: 'Passes defended', forced_fumbles: 'Forced fumbles',
};

// What the ranked number is called: "PPR points" on the toggle positions, "Fantasy points" elsewhere.
export const statName = (f) =>
  hasScoring(f) ? SCORINGS.find((s) => s.v === f.scoring).label : STAT_NAMES[f.stat];
// The fantasy points column, shown next to whatever stat the ranking uses.
export const fantasyName = (f) =>
  PPR_POSITIONS.includes(f.pos) ? SCORINGS.find((s) => s.v === f.scoring).label : 'Fantasy points';

export const MEASURES = [
  { v: 'total', label: 'Total' },
  { v: 'top3', label: 'Top 3' },
  { v: 'avg', label: 'Per player' },
  { v: 'players', label: 'Players' },
];
export const MIN_PLAYERS = 3; // "Per player" needs at least this many, so one star can't top the list
export const TOP_N = 25;

// Common fantasy football scoring. Fumbles, 2-point conversions, fumble recoveries and safeties
// aren't in the data, so they're left out.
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
  const pos = leaderPos(f.pos) ? f.pos : 'WR';
  const stats = LEADER_STATS[pos];
  return {
    ...f,
    pos,
    side: leaderPos(pos).side,
    stat: stats.includes(f.stat) ? f.stat : stats[0],
    scoring: SCORINGS.some((s) => s.v === f.scoring) ? f.scoring : 'ppr',
    measure: MEASURES.some((m) => m.v === f.measure) ? f.measure : 'total',
    group: f.group === 'conference' ? 'conference' : 'school',
    selections: [],
  };
}

export function buildLeaderQuery(f) {
  const byConf = f.group === 'conference';
  const side = leaderPos(f.pos).side;
  const where = [`p.position_group = ${lit(f.pos)}`, 'p.college is not null'];
  if (f.status === 'active') where.push('p.is_active');
  if (f.teams) where.push(`s.team in (${f.teams.map(lit).join(', ')})`);
  if (byConf) where.push(`p.college_conference is not null and p.college_conference <> 'Other'`);
  else if (f.limitConf && f.limitConf !== 'ALL') where.push(`p.college_conference = ${lit(f.limitConf)}`);

  const fantasy = f.stat === 'fantasy';
  const valueSql = fantasy ? pointsSql(side, f.scoring) : `(${STATS[f.stat].sql})::DOUBLE`;
  // On the toggle positions, also score every format, to say whether the leader holds up under all three.
  const alts = hasScoring(f) ? SCORINGS.map((s) => s.v) : [];
  const grp = byConf ? 'p.college_conference' : 'p.college';
  const rankCol = { total: 'total', top3: 'top3', avg: 'avg', players: 'players' }[f.measure] || 'total';

  return `
with by_season as (${bySeasonSql(f)}),
per_player as (
  select f.player_id, arg_max(f.team, f.season) as team, coalesce(${valueSql}, 0)::DOUBLE as v,
    ${pointsSql(side, f.scoring)}::DOUBLE as pts
    ${alts.map((a) => `, ${pointsSql(side, a)}::DOUBLE as v_${a}`).join('')}
  from by_season f
  group by f.player_id
),
j as (
  select ${grp} as grp, p.player_name, p.college as school, p.college_conference as conference, s.*,
    row_number() over (partition by ${grp} order by s.v desc) as rn
    ${alts.map((a) => `, row_number() over (partition by ${grp} order by s.v_${a} desc) as rn_${a}`).join('')}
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
    sum(v)::DOUBLE as total,
    (sum(v) filter (where rn <= 3))::DOUBLE as top3,
    (sum(v) / count(*))::DOUBLE as avg,
    sum(pts)::DOUBLE as fantasy,
    arg_max(player_name, v) as top_player,
    arg_max(school, v) as top_school,
    max(v)::DOUBLE as top_value
    ${alts.map((a) => `,
    sum(v_${a})::DOUBLE as total_${a},
    (sum(v_${a}) filter (where rn_${a} <= 3))::DOUBLE as top3_${a},
    (sum(v_${a}) / count(*))::DOUBLE as avg_${a}`).join('')}
  from j
  group by 1
)
select * from g
where ${f.measure === 'avg' ? `players >= ${MIN_PLAYERS}` : 'true'}
order by ${rankCol} desc, total desc, name
limit ${TOP_N}
`;
}

// Which scoring formats the leader also wins: compares rows under each format with the same measure.
export function leaderUnderEach(rows, f) {
  if (!hasScoring(f) || f.measure === 'players' || rows.length < 2) return null;
  return SCORINGS.map((s) => {
    const key = `${f.measure}_${s.v}`;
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

// Home page cards: the top three schools at every position, by total fantasy points
// (PPR on offense) from active alumni, regular season.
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
  where p.is_active and p.college is not null and p.position_group in (${positions})
),
g as (
  select pos, school, sum(v)::DOUBLE as total, count(*)::INTEGER as players,
    arg_max(player_name, v) as top_player, max(v)::DOUBLE as top_value
  from j
  group by pos, school
)
select * from (select *, row_number() over (partition by pos order by total desc, school) as rk from g)
where rk <= 3
order by pos, rk
`;
}
