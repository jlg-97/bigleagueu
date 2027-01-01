-- Fails if any pre-1999 row is out of range, duplicated, or has an impossible negative count.
-- Yards are allowed to be negative (e.g. a catch for -8 yards, or quarterback kneel-downs).
select player_id, season, season_type, 'bad row' as problem
from {{ ref('stg_pre1999_seasons') }}
where season >= 1999 or season < 1920
   or least(games, completions, pass_attempts, passing_tds, interceptions_thrown, carries, rushing_tds,
            receptions, receiving_tds, sacks, interceptions, total_tackles) < 0
union all
select player_id, season, season_type, 'duplicate' as problem
from {{ ref('stg_pre1999_seasons') }}
group by 1, 2, 3
having count(*) > 1
union all
-- Fantasy points score solo and assisted tackles separately, so a total without both would silently score 0.
select player_id, season, season_type, 'tackles without solo and assisted' as problem
from {{ ref('stg_pre1999_seasons') }}
where total_tackles is not null and (solo_tackles is null or assisted_tackles is null)
