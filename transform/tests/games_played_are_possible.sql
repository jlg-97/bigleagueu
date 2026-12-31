-- Nobody plays more regular season games than there are weeks (18 with a mid-season trade) or more than 4 playoff games.
select player_id, season, season_type, games
from {{ ref('fct_player_season') }}
where games > case when season_type = 'POST' then 4 else 18 end
