-- One row per player and game he was on the field for (offense, defense or special teams), from snap counts.
-- nflverse's weekly stats only have a row when a player records a stat, so on their own they miss most of an
-- offensive lineman's games. Snap counts start in 2013.
select distinct
    p.player_id,
    s.season::integer                                          as season,
    s.week::integer                                            as week,
    case when s.game_type = 'REG' then 'REG' else 'POST' end   as season_type,
    s.game_id,
    s.team
from {{ source('nflverse', 'snap_counts') }} s
join {{ ref('stg_players') }} p on p.pfr_id = s.pfr_player_id
where coalesce(s.offense_snaps, 0) + coalesce(s.defense_snaps, 0) + coalesce(s.st_snaps, 0) > 0
