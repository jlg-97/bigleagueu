-- Players on an NFL team this season, from nflverse's rosters, with the team they were last on.
-- The players file can lag the rosters by months for practice squad and injured reserve players.
-- Left out: players who retired (RET) and players cut before the season started (CUT with week 1).
select
    gsis_id                 as player_id,
    arg_max(team, season)   as team
from {{ source('nflverse', 'rosters') }}
where gsis_id is not null
  and season >= (select max(season) from {{ ref('stg_player_stats') }})
  and status <> 'RET'
  and not (status = 'CUT' and coalesce(week, 1) <= 1)
group by 1
