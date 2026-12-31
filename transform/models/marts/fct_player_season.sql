-- One row per player, season and season type (REG or POST).
-- 1999 on comes from nflverse, plus the few 1999-2000 games nflverse lacks (filled where they can be proven);
-- earlier seasons come from the checked pre-1999 Wikipedia seed.
-- A player traded mid-season gets one row, credited to the last team he played for.
--
-- games: from 2013 on, every game he was on the field for (snap counts) or recorded a stat in. Before 2013 nflverse
-- has no snap counts, so it is only the games with a stat. That is close for most positions but far too low for
-- offensive linemen, so theirs are left blank before 2013.
with stat_weeks as (
    select * from {{ ref('stg_player_stats') }}
    union all by name
    select * from {{ ref('stg_missing_game_stats') }}
),

-- Games a player was in without recording a stat: every stat is a real 0.
weekly as (
    select * from stat_weeks
    union all by name
    select
        g.*,
        0 as completions, 0 as attempts, 0 as passing_yards, 0 as passing_tds, 0 as passing_interceptions,
        0 as carries, 0 as rushing_yards, 0 as rushing_tds,
        0 as targets, 0 as receptions, 0 as receiving_yards, 0 as receiving_tds,
        0 as def_tackles_solo, 0 as def_tackle_assists, 0 as def_tackles_for_loss, 0 as def_sacks, 0 as def_qb_hits,
        0 as def_interceptions, 0 as def_pass_defended, 0 as def_fumbles_forced, 0 as def_tds
    from {{ ref('stg_games_played') }} g
    anti join stat_weeks s on s.player_id = g.player_id and s.game_id = g.game_id
),

nflverse as (
    select
        player_id,
        season,
        season_type,
        arg_max(team, week)                  as team,
        case when season >= 2013
               or player_id not in (select player_id from {{ ref('stg_players') }} where position_group = 'OL')
             then count(distinct game_id) end as games,

        -- passing
        sum(completions)                     as completions,
        sum(attempts)                        as pass_attempts,
        sum(passing_yards)                   as passing_yards,
        sum(passing_tds)                     as passing_tds,
        sum(passing_interceptions)           as interceptions_thrown,

        -- rushing
        sum(carries)                         as carries,
        sum(rushing_yards)                   as rushing_yards,
        sum(rushing_tds)                     as rushing_tds,

        -- receiving
        -- nflverse has no targets for 2003-2008, tackles for loss for 2003-2011 or QB hits for 2003-2005 (it
        -- shows 0 for nearly everyone), so those are blank, not 0.
        case when season not between 2003 and 2008 then sum(targets) end as targets,
        sum(receptions)                      as receptions,
        sum(receiving_yards)                 as receiving_yards,
        sum(receiving_tds)                   as receiving_tds,

        -- defense
        sum(def_tackles_solo)                as solo_tackles,
        sum(def_tackle_assists)              as assisted_tackles,
        sum(def_tackles_solo) + sum(def_tackle_assists) as total_tackles,
        case when season not between 2003 and 2011 then sum(def_tackles_for_loss) end as tackles_for_loss,
        sum(def_sacks)                       as sacks,
        case when season not between 2003 and 2005 then sum(def_qb_hits) end as qb_hits,
        sum(def_interceptions)               as interceptions,
        sum(def_pass_defended)               as passes_defended,
        sum(def_fumbles_forced)              as forced_fumbles,
        sum(def_tds)                         as defensive_tds,

        -- kicking and punting
        sum(fg_made)                         as fg_made,
        sum(fg_att)                          as fg_attempts,
        sum(pat_made)                        as pat_made,
        sum(pt_att)                          as punts,
        sum(pt_yards)                        as punt_yards
    from weekly
    -- a handful of stat rows belong to players missing from the players file; skip them
    where player_id in (select player_id from {{ ref('stg_players') }})
    group by player_id, season, season_type
),

pre1999 as (
    select * exclude (source_url) replace (games::INTEGER as games)
    from {{ ref('stg_pre1999_seasons') }}
)

select * from nflverse
union all by name
select * from pre1999
