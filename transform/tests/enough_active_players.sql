-- Around 2,300 players are active in a season. Far fewer means the "active" rule broke (for example when nflverse
-- moves players to the next season in the spring), which would quietly wreck the home page and Position U.
-- The check waits until the season is a few weeks old.
select count(*) filter (where is_active) as active_players
from {{ ref('dim_players') }}
having active_players < 1500
   and (select max(games) from {{ ref('fct_player_season') }}
        where season_type = 'REG' and season = (select max(season) from {{ ref('fct_player_season') }})) >= 4
