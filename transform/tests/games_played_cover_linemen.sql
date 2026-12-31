-- Games played should come from snap counts, so offensive linemen (who rarely record a stat) must have about as many
-- games as they really play: at least 12 linemen per NFL game. Fails if snap counts stop loading or matching.
-- The newest season is skipped, because snap counts arrive a little after the stats.
select f.season, sum(f.games) as lineman_games
from {{ ref('fct_player_season') }} f
join {{ ref('dim_players') }} p using (player_id)
where p.position_group = 'OL' and f.season_type = 'REG' and f.season >= 2013
  and f.season < (select max(season) from {{ ref('fct_player_season') }})
group by f.season
having sum(f.games) < 256 * 12
