"""Step 5 of the pre-1999 fill: turn the checked Wikipedia rows into dbt seeds.

Check 3 happens here: every pre-1999 season must match an NFL roster spot that year in nflverse's
rosters (by gsis or PFR id). Rows that don't (CFL, NFL Europe, seasons on the shelf) are dropped.
Team codes come from those rosters and are mapped to today's franchise codes.

Run from the repo root:  python ingest/pre1999/build_seed.py
Reads   ingest/pre1999/full_seasons.csv, full_results.csv, all_players.csv, data/raw/nflverse/rosters.parquet
Writes  transform/seeds/pre1999_seasons.csv and transform/seeds/pre1999_players.csv
"""
import duckdb

STATS = ["games", "completions", "pass_attempts", "passing_yards", "passing_tds", "interceptions_thrown",
         "carries", "rushing_yards", "rushing_tds", "targets", "receptions", "receiving_yards", "receiving_tds",
         "total_tackles", "solo_tackles", "assisted_tackles", "tackles_for_loss", "sacks", "interceptions",
         "passes_defended", "forced_fumbles"]

con = duckdb.connect()
con.execute("create table s as select * from read_csv_auto('ingest/pre1999/full_seasons.csv')")
con.execute("create table r as select * from read_csv_auto('ingest/pre1999/full_results.csv')")
con.execute("create table p as select * from read_csv_auto('ingest/pre1999/all_players.csv', all_varchar = true)")
con.execute("""create table ro as
  select distinct season, team, gsis_id, pfr_id from 'data/raw/nflverse/rosters.parquet' where season < 1999""")

# Tackles weren't recorded consistently before 1994 (Pro Football Reference starts complete tackle data there),
# and tackles for loss only appear in NFL gamebooks from 1999: leave them blank.
stat_cols = ",\n    ".join(
    f"case when s.season < 1994 then null else s.{c} end as {c}" if c in ("total_tackles", "solo_tackles", "assisted_tackles")
    else f"null::DOUBLE as {c}" if c == "tackles_for_loss"
    else f"s.{c}" for c in STATS)

con.execute(f"""
create table seasons as
with roster as (
  -- team per player and season from nflverse rosters (gsis id first, PFR id for older records).
  -- A player traded mid-season is on two rosters: credit the season to the last team he played for
  -- (the last team Wikipedia lists), the same rule nflverse seasons use.
  select s.gsis_id, s.season, s.season_type,
         coalesce(
           (select max(ro.team) filter (where ro.team = last_team) from ro where ro.season = s.season and (ro.gsis_id = s.gsis_id or ro.pfr_id = p.pfr_id)),
           (select min(ro.team) from ro where ro.season = s.season and ro.gsis_id = s.gsis_id),
           (select min(ro.team) from ro where ro.season = s.season and ro.pfr_id = p.pfr_id)
         ) as roster_team
  from (select *, case split_part(team, '/', -1) when 'KAN' then 'KC' when 'PHX' then 'PHO' when 'GNB' then 'GB'
                    when 'NWE' then 'NE' when 'SFO' then 'SF' when 'TAM' then 'TB' when 'NOR' then 'NO'
                    when 'SDG' then 'SD' else split_part(team, '/', -1) end as last_team from s) s
  join p using (gsis_id)
)
select
  s.gsis_id as player_id,
  s.season,
  s.season_type,
  case
    when roster_team in ('RAI', 'OAK') then 'LV'
    when roster_team = 'RAM' or (roster_team = 'STL' and s.season >= 1995) then 'LA'
    when roster_team = 'PHO' or (roster_team = 'STL' and s.season <= 1987) then 'ARI'
    when roster_team = 'HOU' and s.season <= 1996 then 'TEN'
    when roster_team = 'SD' then 'LAC'
    when roster_team = 'BAL' and s.season <= 1983 then 'IND'
    else roster_team
  end as team,
  {stat_cols},
  replace(replace(s.source_url, '"', '%22'), ' ', '_') as source_url  -- URL-safe, so the CSV stays clean
from s
join roster using (gsis_id, season, season_type)
where roster_team is not null          -- check 3: on an NFL roster that season
order by player_id, season, season_type
""")

dropped = con.execute("select count(*) from s").fetchone()[0] - con.execute("select count(*) from seasons").fetchone()[0]
con.execute("""
create table players as
select
  p.gsis_id as player_id,
  p.player_name,
  case when exists (select 1 from seasons x where x.player_id = p.gsis_id and x.season_type = 'REG')
       then 'filled' else 'missing' end as pre1999_status,
  coalesce(r.wikipedia_title, '') as wikipedia_title,
  coalesce(r.reason, '') as note
from p left join r using (gsis_id)
order by p.player_name
""")
con.execute("copy seasons to 'transform/seeds/pre1999_seasons.csv' (header)")
con.execute("copy players to 'transform/seeds/pre1999_players.csv' (header)")
filled = con.execute("select count(*) from players where pre1999_status = 'filled'").fetchone()[0]
rows = con.execute("select count(*) from seasons").fetchone()[0]
print(f"Wrote {rows} pre-1999 seasons ({dropped} rows dropped: no NFL roster spot that season).")
print(f"{filled} players filled, {con.execute('select count(*) from players').fetchone()[0] - filled} marked missing.")
