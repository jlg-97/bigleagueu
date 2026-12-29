-- Pre-1999 seasons from Wikipedia that passed all three checks (see ingest/pre1999/README.md).
-- nflverse player stats start in 1999, so these fill earlier seasons for players whose careers began before then.
-- Types are set here because some stats are blank for every pre-1999 season.
select
    player_id::varchar as player_id,
    season::integer as season,
    season_type::varchar as season_type,
    team::varchar as team,
    try_cast(games as double) as games,
    try_cast(completions as double) as completions,
    try_cast(pass_attempts as double) as pass_attempts,
    try_cast(passing_yards as double) as passing_yards,
    try_cast(passing_tds as double) as passing_tds,
    try_cast(interceptions_thrown as double) as interceptions_thrown,
    try_cast(carries as double) as carries,
    try_cast(rushing_yards as double) as rushing_yards,
    try_cast(rushing_tds as double) as rushing_tds,
    try_cast(targets as double) as targets,
    try_cast(receptions as double) as receptions,
    try_cast(receiving_yards as double) as receiving_yards,
    try_cast(receiving_tds as double) as receiving_tds,
    try_cast(total_tackles as double) as total_tackles,
    try_cast(solo_tackles as double) as solo_tackles,
    try_cast(assisted_tackles as double) as assisted_tackles,
    try_cast(tackles_for_loss as double) as tackles_for_loss,
    try_cast(sacks as double) as sacks,
    try_cast(interceptions as double) as interceptions,
    try_cast(passes_defended as double) as passes_defended,
    try_cast(forced_fumbles as double) as forced_fumbles,
    source_url::varchar as source_url
from {{ ref('pre1999_seasons') }}
where season::integer < 1999
  -- Regular season only: the checks compare against official career totals, which leave out the playoffs,
  -- and many Wikipedia pages have no playoff table, so pre-1999 playoff rows can't be verified.
  and season_type = 'REG'
  and player_id in (select player_id from {{ ref('stg_players') }})
