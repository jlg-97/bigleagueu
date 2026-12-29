-- Fails if nflverse and the pre-1999 seed ever overlap for the same player, season and season type.
select player_id, season, season_type, count(*) as n
from {{ ref('fct_player_season') }}
group by 1, 2, 3
having count(*) > 1
