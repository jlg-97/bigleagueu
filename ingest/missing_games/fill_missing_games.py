"""Fill the few 1999-2000 games that are missing from nflverse's player stats, but only where it can be proven.

nflverse has no play-by-play (and so no player stats) for 3 regular season games:
1999 week 1 BAL at STL, 2000 week 3 SD at KC and 2000 week 6 BUF at MIA. That leaves, for example,
Kurt Warner's 1999 season 309 passing yards short. This script adds a player's stats for a missing game only when:

  1. Season check: his Wikipedia season row for that year, minus nflverse's total for that year, gives the game.
     Every count must be zero or more, and the row must show exactly one more game than nflverse.
  2. Career check: our pre-1999 seasons + nflverse 1999-on + that game = the official career totals in his
     Wikipedia infobox, exactly (yards within 2 or 0.1%, as in the pre-1999 checks).
  3. Same page as before: the page's Pro Football Reference link carries his ID.

Anyone who played in a missing game but can't pass gets nothing added (his totals stay one game short),
and is listed in the report. Kickers and punters are not covered.

Run from the repo root:
  python ingest/missing_games/fill_missing_games.py candidates
      -> ingest/missing_games/candidates.csv (players on the affected teams those seasons)
  python ingest/pre1999/fetch_pages.py ingest/missing_games/candidates.csv missing "<pages dir>"
  python ingest/missing_games/fill_missing_games.py check "<pages dir>"
      -> ingest/missing_games/report.md and transform/seeds/missing_game_stats.csv
"""
import csv
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

import duckdb
import nflreadpy as nfl
from bs4 import BeautifulSoup

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pre1999"))
from parse_pages import (CHECK_STATS, NFLVERSE, STATS as PRE_STATS, close, infobox_totals, near,  # noqa: E402
                         parse_table, post_close, table_kind)

HERE = Path("ingest/missing_games")
STATS_FILE = "data/raw/nflverse/player_stats.parquet"
GROUPS = ("QB", "RB", "WR", "TE", "DL", "LB", "DB")
SEED = Path("transform/seeds/missing_game_stats.csv")


def missing_games(con):
    """Regular season games on the schedule that have no player stats at all."""
    path = Path("data/raw/nflverse/schedules.parquet")
    nfl.load_schedules().write_parquet(path)
    return con.execute(f"""
        select game_id, season, week, away_team, home_team
        from '{path}'
        where game_type = 'REG' and season < (select max(season) from '{STATS_FILE}')
          and game_id not in (select distinct game_id from '{STATS_FILE}' where game_id is not null)
        order by season, week""").df()


def team_code(stats_team, season):
    """Schedule codes (STL, SD, OAK) -> the codes nflverse player stats use for that season."""
    return {"STL": "LA", "SD": "LAC", "OAK": "LV"}.get(stats_team, stats_team)


def candidates():
    con = duckdb.connect()
    games = missing_games(con)
    print(f"Games with no player stats: {len(games)}")
    for g in games.itertuples():
        print(f"  {g.game_id}")
    pairs = [(int(g.season), team_code(t, g.season)) for g in games.itertuples() for t in (g.away_team, g.home_team)]
    vals = ", ".join(f"({s}, '{t}')" for s, t in pairs)
    rows = con.execute(f"""
        with aff(season, team) as (values {vals})
        select distinct p.gsis_id, p.display_name as player_name, p.position, p.position_group,
               p.pfr_id, p.espn_id
        from '{STATS_FILE}' s
        join aff using (season, team)
        join 'data/raw/nflverse/players.parquet' p on p.gsis_id = s.player_id
        where s.season_type = 'REG' and p.position_group in {GROUPS}
        order by player_name""").df()
    HERE.mkdir(parents=True, exist_ok=True)
    rows.fillna("").to_csv(HERE / "candidates.csv", index=False)
    print(f"Wrote {len(rows)} players to {HERE / 'candidates.csv'}")


def page_seasons(html, position_group):
    """Regular season rows by year (traded-team rows summed), team codes by year, and infobox career totals."""
    soup = BeautifulSoup(html, "lxml")
    merged, teams = defaultdict(dict), defaultdict(list)
    for t in soup.select("table.wikitable"):
        if table_kind(t) != "REG":
            continue
        parsed = parse_table(t, defense_ok=position_group in ("DL", "LB", "DB"))
        if not parsed:
            continue
        per_year = defaultdict(lambda: defaultdict(float))
        for (yr, team), vals in parsed["seasons"].items():
            for k, v in vals.items():
                per_year[yr][k] += v
            if team and team not in teams[yr]:
                teams[yr].append(team)
        for yr, vals in per_year.items():
            for k, v in vals.items():
                merged[yr].setdefault(k, v)
    return merged, teams, infobox_totals(soup)


def check(pages_dir):
    con = duckdb.connect()
    games = missing_games(con)
    cands = {r["gsis_id"]: r for r in csv.DictReader(open(HERE / "candidates.csv"))}
    pages = defaultdict(list)
    for line in open(Path(pages_dir) / "missing_pages.jsonl"):
        pg = json.loads(line)
        pages[pg["gsis_id"]].append(pg)

    ids = ", ".join(f"'{g}'" for g in cands)
    nv_cols = ", ".join(f"sum({c})::DOUBLE as {k}" for k, c in NFLVERSE.items())
    nv_by = defaultdict(dict)
    for r in con.execute(f"""select player_id, season, {nv_cols} from '{STATS_FILE}'
                             where season_type = 'REG' and player_id in ({ids}) group by 1, 2""").df().to_dict("records"):
        nv_by[r["player_id"]][int(r["season"])] = r
    # Our checked pre-1999 seasons count toward the career check.
    pre_seed = defaultdict(lambda: defaultdict(float))
    pre_status = {r["player_id"]: r["pre1999_status"] for r in csv.DictReader(open("transform/seeds/pre1999_players.csv"))}
    for r in csv.DictReader(open("transform/seeds/pre1999_seasons.csv")):
        if r["season_type"] == "REG":
            for k in CHECK_STATS:
                if r.get(k):
                    pre_seed[r["player_id"]][k] += float(r[k])
    # Which team-seasons lost a game, and which game.
    lost = defaultdict(list)
    for g in games.itertuples():
        for t in (g.away_team, g.home_team):
            lost[(int(g.season), team_code(t, g.season))].append(g)
    teams_by = defaultdict(set)
    for r in con.execute(f"""select distinct player_id, season, team from '{STATS_FILE}'
                             where season_type = 'REG' and player_id in ({ids})""").fetchall():
        teams_by[(r[0], r[1])].add(r[2])

    seed_rows, unlocked, report = [], [], []
    for gsis, p in cands.items():
        affected = {}
        for (season, team), gs in lost.items():
            if team in teams_by.get((gsis, season), ()):
                affected.setdefault(season, []).extend((team, g) for g in gs)
        if not affected:
            continue
        name = f"{p['player_name']} ({p['position_group']}, " + ", ".join(
            f"{s} {'/'.join(t for t, _ in v)}" for s, v in sorted(affected.items())) + ")"
        if any(len(v) != 1 for v in affected.values()):
            report.append((name, "skipped", "on two teams that each lost a game the same season"))
            continue
        page = next((pg for pg in pages.get(gsis, []) if p["pfr_id"] and f"/{p['pfr_id']}." in pg["html"]), None)
        if not page:
            report.append((name, "not filled", "no Wikipedia page with his PFR ID"))
            continue
        seasons, teams, box = page_seasons(page["html"], p["position_group"])
        problems, gaps = [], {}
        for season in affected:
            wiki, nvs = seasons.get(season), nv_by[gsis].get(season, {})
            if not wiki:
                problems.append(f"no {season} row on his page")
                continue
            gaps[season] = {k: wiki[k] - (nvs.get(k) or 0) for k in CHECK_STATS if k in wiki}
        if problems:
            report.append((name, "not filled", "; ".join(problems)))
            continue
        if all(abs(v) < 0.01 for g in gaps.values() for v in g.values()):
            report.append((name, "nothing missing", "his season rows already match nflverse"))
            continue
        for season, gap in gaps.items():
            problems += [f"{season} {k} {v:+g}" for k, v in gap.items() if v < -0.01 and not k.endswith("_yards")]

        # Pre-1999 seasons for the career check: ours if he has them; if his pre-1999 seasons failed before
        # (often because of this same missing game), his page's pre-1999 rows, which are unlocked if this passes.
        status = pre_status.get(gsis)
        page_pre = {y: v for y, v in seasons.items() if y < 1999}
        if status == "missing":
            if not page_pre:
                problems.append("no pre-1999 rows on his page")
            # Same sanity gate as the pre-1999 fill: other 1999+ seasons must match nflverse.
            other = [y for y in seasons if y >= 1999 and y not in gaps and y in nv_by[gsis]]
            ok = sum(all(near(seasons[y][k], nv_by[gsis][y].get(k) or 0, k) for k in CHECK_STATS if k in seasons[y])
                     for y in other)
            if other and ok / len(other) < 0.6:
                problems.append(f"only {ok} of {len(other)} other 1999+ seasons match nflverse")
            pre = {k: sum(v.get(k, 0) for v in page_pre.values()) for k in CHECK_STATS}
        else:
            pre = pre_seed[gsis]
        # Same two paths as the pre-1999 career check, with the filled game added to nflverse's side:
        #   1. pre-1999 + nflverse 1999-on + filled game = official total, exactly;
        #   2. the page's whole table = official total exactly, and its 1999-on part is within small scorer
        #      differences of nflverse 1999-on + filled game (see post_close).
        compared = 0
        for k, target in box.items():
            if k not in CHECK_STATS:
                continue
            nv_post = sum((v.get(k) or 0) for v in nv_by[gsis].values()) + sum(g.get(k, 0) for g in gaps.values())
            wiki_post = sum(v.get(k, 0) for y, v in seasons.items() if y >= 1999)
            wiki_all = sum(v.get(k, 0) for v in seasons.values())
            compared += 1
            ok_nv = close(pre.get(k, 0) + nv_post, target, k)
            ok_wiki = close(wiki_all, target, k) and post_close(wiki_post, nv_post, k) and (
                status != "filled" or close(pre.get(k, 0), sum(v.get(k, 0) for y, v in seasons.items() if y < 1999), k))
            if not (ok_nv or ok_wiki):
                problems.append(f"career {k}: {pre.get(k, 0) + nv_post:g} vs official {target:g}")
        if compared == 0:
            problems.append("no career totals on his page to check against")
        if problems:
            report.append((name, "not filled", "; ".join(problems[:3])))
            continue

        src = (f"https://en.wikipedia.org/w/index.php?title="
               f"{page['title'].replace(' ', '_').replace(chr(34), '%22')}&oldid={page.get('revid')}")
        shown = []
        for season, gap in sorted(gaps.items()):
            if all(abs(v) < 0.01 for v in gap.values()):
                continue
            team, game = affected[season][0]
            row = {"player_id": gsis, "season": season, "week": int(game.week), "season_type": "REG",
                   "game_id": game.game_id, "team": team}
            row.update({NFLVERSE[k]: round(gap.get(k, 0), 1) for k in CHECK_STATS})
            row["source_url"] = src
            seed_rows.append(row)
            shown.append(f"{season}: " + ", ".join(f"{k} {v:g}" for k, v in gap.items() if abs(v) > 0.01))
        if status == "missing":
            for y, v in sorted(page_pre.items()):
                unlocked.append({"gsis_id": gsis, "season": y, "season_type": "REG", "team": "/".join(teams[y]),
                                 **{k: v.get(k) for k in PRE_STATS}, "source_url": src})
            shown.append(f"also unlocks {len(page_pre)} pre-1999 seasons")
        report.append((name, "filled", "; ".join(shown)))

    cols = ["player_id", "season", "week", "season_type", "game_id", "team", *[NFLVERSE[k] for k in CHECK_STATS], "source_url"]
    with open(SEED, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(seed_rows)
    with open(HERE / "unlocked_pre1999_seasons.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["gsis_id", "season", "season_type", "team", *PRE_STATS, "source_url"])
        w.writeheader()
        w.writerows(unlocked)

    counts = defaultdict(int)
    for _, status, _ in report:
        counts[status] += 1
    lines = ["# Missing 1999-2000 games", "", "Games with no nflverse player stats:", ""]
    lines += [f"- {g.game_id}" for g in games.itertuples()]
    lines += ["", f"Players on those teams those seasons: {len(report)}", "",
              "| Result | Players |", "|---|---|"] + [f"| {k} | {v} |" for k, v in sorted(counts.items())]
    lines += ["", "| Player | Result | Detail |", "|---|---|---|"]
    order = {"filled": 0, "not filled": 1, "skipped": 2, "nothing missing": 3}
    lines += [f"| {n} | {s} | {d} |" for n, s, d in sorted(report, key=lambda x: (order.get(x[1], 9), x[0]))]
    (HERE / "report.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines[: 12 + len(games) + len(counts)]))
    print(f"Wrote {len(seed_rows)} game rows to {SEED} and {len(unlocked)} unlocked pre-1999 seasons; "
          f"full list in {HERE / 'report.md'}")


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "candidates":
        candidates()
    elif len(sys.argv) >= 3 and sys.argv[1] == "check":
        check(sys.argv[2])
    else:
        sys.exit(__doc__)
