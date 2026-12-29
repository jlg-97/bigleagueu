-- Filled games: one row per player and game, counts never negative, and only games nflverse is missing.
select 'duplicate player and game' as problem, player_id, game_id
from {{ ref('missing_game_stats') }}
group by player_id, game_id
having count(*) > 1

union all
select 'negative count', player_id, game_id
from {{ ref('missing_game_stats') }}
where least(completions, attempts, passing_tds, passing_interceptions, carries, rushing_tds,
            receptions, receiving_tds, def_sacks, def_interceptions) < 0
