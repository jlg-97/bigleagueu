-- Anyone on an NFL team this season, practice squad and injured reserve included, counts as active
-- (see "What counts as active?" on the About page).
select p.player_id, p.player_name
from {{ ref('dim_players') }} p
join {{ ref('stg_current_rosters') }} r using (player_id)
where not p.is_active
