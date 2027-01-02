with current_season as (
    select max(season) as season from {{ ref('stg_player_stats') }}
)

select
    p.player_id,
    p.player_name,
    p.position,
    p.position_group,
    p.side,
    p.headshot_url,
    coalesce(pc.school, pc.college_raw, 'Unknown') as college,   -- shown on the site
    pc.school is not null                          as college_matched,
    coalesce(s.conference, 'Other')                as college_conference,
    s.color                                        as college_color,
    s.alt_color                                    as college_alt_color,
    -- the players file lags for some practice squad and injured reserve players; the roster has their real team
    case when p.last_season >= cs.season then p.latest_team
         else coalesce(r.team, p.latest_team) end   as latest_team,
    t.conference                                   as nfl_conference,
    t.division                                     as nfl_division,
    p.rookie_season,
    p.last_season,
    -- With an NFL team at some point this season. ">=" because nflverse moves players to the next season in the
    -- spring, months before that season has any stats: "=" would empty every "active" list until September.
    -- The roster catches practice squad and injured reserve players whose last_season hasn't caught up.
    p.last_season >= cs.season or r.player_id is not null as is_active,
    p.draft_year,
    p.draft_round,
    p.draft_pick,
    coalesce(d.probowls, 0)                        as pro_bowls,
    coalesce(d.allpro, 0)                          as all_pros,
    -- careers that began before 1999: 'filled' if pre-1999 stats were added, 'missing' if not (shown with a dagger)
    case when coalesce(p.rookie_season, p.draft_year) < 1999
         then coalesce(pp.pre1999_status, 'missing') end as pre1999_status
from {{ ref('stg_players') }} p
cross join current_season cs
left join {{ ref('stg_current_rosters') }} r using (player_id)
left join {{ ref('int_player_college') }} pc using (player_id)
left join {{ ref('dim_schools') }} s on s.school = pc.school
left join {{ ref('stg_draft_picks') }} d using (player_id)
left join {{ ref('nfl_teams') }} t
    on t.team = case when p.last_season >= cs.season then p.latest_team else coalesce(r.team, p.latest_team) end
left join {{ ref('pre1999_players') }} pp using (player_id)
-- only players who have recorded at least one stat or been on the field for at least one play
where p.player_id in (select player_id from {{ ref('stg_player_stats') }})
   or p.player_id in (select player_id from {{ ref('stg_games_played') }})
