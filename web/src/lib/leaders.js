// Leaderboard: rank schools (or conferences) by their NFL alumni at one position.
import { lit } from './sql.js';
import { STATS, bySeasonSql } from './stats.js';

export const LEADER_POSITIONS = [
  { v: 'QB', side: 'O', label: 'Quarterbacks', u: 'QBU' },
  { v: 'RB', side: 'O', label: 'Running backs', u: 'RBU' },
  { v: 'WR', side: 'O', label: 'Wide receivers', u: 'WRU' },
  { v: 'TE', side: 'O', label: 'Tight ends', u: 'TEU' },
  { v: 'DL', side: 'D', label: 'Defensive line', u: 'DLU' },
  { v: 'LB', side: 'D', label: 'Linebackers', u: 'LBU' },
  { v: 'DB', side: 'D', label: 'Defensive backs', u: 'DBU' },
];
export const leaderPos = (v) => LEADER_POSITIONS.find((p) => p.v === v);

// The stats that matter most for each position, first one is the default.
export const LEADER_STATS = {
  QB: ['passing_yards', 'passing_tds', 'rushing_yards'],
  RB: ['rushing_yards', 'rushing_tds', 'scrimmage_yards', 'receiving_yards'],
  WR: ['receiving_yards', 'receiving_tds', 'receptions', 'targets'],
  TE: ['receiving_yards', 'receiving_tds', 'receptions', 'targets'],
  DL: ['sacks', 'tackles_for_loss', 'qb_hits', 'total_tackles'],
  LB: ['total_tackles', 'sacks', 'tackles_for_loss', 'interceptions'],
  DB: ['interceptions', 'passes_defended', 'total_tackles', 'forced_fumbles'],
};

export const STAT_NAMES = {
  passing_yards: 'Passing yards', passing_tds: 'Passing TDs', rushing_yards: 'Rushing yards', rushing_tds: 'Rushing TDs',
  scrimmage_yards: 'Scrimmage yards', receiving_yards: 'Receiving yards', receiving_tds: 'Receiving TDs',
  receptions: 'Receptions', targets: 'Targets', sacks: 'Sacks', tackles_for_loss: 'Tackles for loss', qb_hits: 'QB hits',
  total_tackles: 'Tackles', interceptions: 'Interceptions', passes_defended: 'Passes defended', forced_fumbles: 'Forced fumbles',
};

export const MEASURES = [
  { v: 'total', label: 'Total' },
  { v: 'avg', label: 'Per player' },
  { v: 'players', label: 'Players' },
];
export const MIN_PLAYERS = 3; // "Per player" needs at least this many, so one star can't top the list
export const TOP_N = 25;

// Make leaderboard filters consistent: a real position, a stat that fits it, and its side of the ball.
export function normalizeLeaders(f) {
  const pos = leaderPos(f.pos) ? f.pos : 'WR';
  const stats = LEADER_STATS[pos];
  return {
    ...f,
    pos,
    side: leaderPos(pos).side,
    stat: stats.includes(f.stat) ? f.stat : stats[0],
    measure: MEASURES.some((m) => m.v === f.measure) ? f.measure : 'total',
    group: f.group === 'conference' ? 'conference' : 'school',
    selections: [],
  };
}

export function buildLeaderQuery(f) {
  const byConf = f.group === 'conference';
  const where = [`p.position_group = ${lit(f.pos)}`, 'p.college is not null'];
  if (f.status === 'active') where.push('p.is_active');
  if (f.teams) where.push(`s.team in (${f.teams.map(lit).join(', ')})`);
  if (byConf) where.push(`p.college_conference is not null and p.college_conference <> 'Other'`);
  else if (f.limitConf && f.limitConf !== 'ALL') where.push(`p.college_conference = ${lit(f.limitConf)}`);

  const rankCol = { total: 'total', avg: 'avg', players: 'players' }[f.measure] || 'total';
  return `
with by_season as (${bySeasonSql(f)}),
per_player as (
  select f.player_id, arg_max(f.team, f.season) as team, coalesce((${STATS[f.stat].sql})::DOUBLE, 0) as v
  from by_season f
  group by f.player_id
),
j as (
  select p.player_name, p.college as school, p.college_conference as conference, s.v
  from per_player s
  join dim_players p using (player_id)
  where ${where.join('\n    and ')}
),
g as (
  select
    ${byConf ? 'conference' : 'school'} as name,
    any_value(conference) as conference,
    count(*)::INTEGER as players,
    count(distinct school)::INTEGER as schools,
    sum(v)::DOUBLE as total,
    (sum(v) / count(*))::DOUBLE as avg,
    arg_max(player_name, v) as top_player,
    arg_max(school, v) as top_school,
    max(v)::DOUBLE as top_value
  from j
  group by 1
)
select * from g
where ${f.measure === 'avg' ? `players >= ${MIN_PLAYERS}` : 'true'}
order by ${rankCol} desc, total desc, name
limit ${TOP_N}
`;
}
