-- Player stats for the few 1999-2000 games missing from nflverse, filled only where the player's season and
-- official career totals prove them (see ingest/missing_games/fill_missing_games.py).
-- Shaped like nflverse's weekly rows so they add up with them. If nflverse ever adds a game, its own rows win.
select
    player_id,
    season,
    week,
    season_type,
    game_id,
    team,
    completions::double            as completions,
    attempts::double               as attempts,
    passing_yards::double          as passing_yards,
    passing_tds::double            as passing_tds,
    passing_interceptions::double  as passing_interceptions,
    carries::double                as carries,
    rushing_yards::double          as rushing_yards,
    rushing_tds::double            as rushing_tds,
    receptions::double             as receptions,
    receiving_yards::double        as receiving_yards,
    receiving_tds::double          as receiving_tds,
    def_sacks::double              as def_sacks,
    def_interceptions::double      as def_interceptions
from {{ ref('missing_game_stats') }}
where game_id not in (select distinct game_id from {{ ref('stg_player_stats') }} where game_id is not null)
  and player_id in (select player_id from {{ ref('stg_players') }})
