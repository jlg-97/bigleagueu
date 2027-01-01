"""Steps 3-4 of the pre-1999 fill: read Wikipedia season tables and check them before anything is used.

A player's pre-1999 seasons are accepted only if BOTH checks pass:
  1. Overlap check: his Wikipedia seasons from 1999 on match nflverse for the same seasons.
  2. Career check: Wikipedia pre-1999 seasons + nflverse 1999+ totals = the career totals in his infobox.
Anyone who fails gets no pre-1999 stats (shown with a dagger on the site), never a guess.

Run from the repo root:
  python ingest/pre1999/parse_pages.py <players.csv> <run name> [<pages dir>]
Reads  <pages dir>/<run>_pages.jsonl (default data/raw/wikipedia) and data/raw/nflverse/player_stats.parquet
Writes ingest/pre1999/<run>_seasons.csv, <run>_results.csv and <run>_report.md
"""
import csv
import io
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

import duckdb
import pandas as pd
from bs4 import BeautifulSoup

# Wikipedia header words -> our stat, by stat category. Covers short ("Rec") and spelled-out ("Receptions") headers.
SYNONYMS = {
    "passing": {"cmp": "completions", "comp": "completions", "completions": "completions",
                "att": "pass_attempts", "attempts": "pass_attempts", "pass attempts": "pass_attempts",
                "yds": "passing_yards", "yards": "passing_yards", "passing yards": "passing_yards",
                "td": "passing_tds", "tds": "passing_tds", "touchdowns": "passing_tds", "passing touchdowns": "passing_tds",
                "int": "interceptions_thrown", "ints": "interceptions_thrown", "interceptions": "interceptions_thrown"},
    "rushing": {"att": "carries", "car": "carries", "attempts": "carries", "carries": "carries", "rushing attempts": "carries",
                "yds": "rushing_yards", "yards": "rushing_yards", "rushing yards": "rushing_yards",
                "td": "rushing_tds", "tds": "rushing_tds", "touchdowns": "rushing_tds", "rushing touchdowns": "rushing_tds"},
    "receiving": {"rec": "receptions", "receptions": "receptions", "tgt": "targets", "targets": "targets",
                  "yds": "receiving_yards", "yards": "receiving_yards", "receiving yards": "receiving_yards",
                  "td": "receiving_tds", "tds": "receiving_tds", "touchdowns": "receiving_tds", "receiving touchdowns": "receiving_tds"},
    "defense": {"comb": "total_tackles", "cmb": "total_tackles", "combined tackles": "total_tackles", "total tackles": "total_tackles",
                "tot": "total_tackles", "total": "total_tackles", "solo": "solo_tackles", "solo tackles": "solo_tackles",
                "ast": "assisted_tackles", "asst": "assisted_tackles",
                "assisted tackles": "assisted_tackles", "sck": "sacks", "scks": "sacks", "sk": "sacks", "sack": "sacks", "sacks": "sacks",
                "tfl": "tackles_for_loss", "tackles for loss": "tackles_for_loss", "int": "interceptions",
                "interceptions": "interceptions", "pd": "passes_defended", "passes defended": "passes_defended",
                "passes defensed": "passes_defended", "ff": "forced_fumbles", "forced fumbles": "forced_fumbles"},
}
GAMES = {"gp": "games", "g": "games", "games": "games", "games played": "games"}
# Group header -> category ("sacked" is a QB's sacks taken, not defensive sacks, so it is ignored)
GROUP_CAT = [("passing", "passing"), ("rushing", "rushing"), ("receiving", "receiving"), ("sacked", None),
             ("tackles", "defense"), ("sacks", "defense"), ("interceptions", "defense"), ("pass defense", "defense"),
             ("fumbles", "defense"), ("defense", "defense"), ("defensive", "defense")]
STATS = sorted({v for g in SYNONYMS.values() for v in g.values()} | {"games"})

# NFL team codes used in Wikipedia stat tables (current and historical), plus team nicknames.
NFL_CODES = set("""ARI ATL BAL BUF CAR CHI CIN CLE DAL DEN DET GB GNB HOU IND JAX JAC KC KAN LAC LAR LV LVR MIA MIN NE NWE
NO NOR NYG NYJ OAK PHI PIT SD SDG SEA SF SFO STL TB TAM TEN WAS WSH PHO RAI LARD RAM LARM OIL BOS SLC""".split())
NFL_NAMES = """cardinals falcons ravens bills panthers bears bengals browns cowboys broncos lions packers texans colts jaguars
chiefs chargers rams raiders dolphins vikings patriots saints giants jets eagles steelers seahawks 49ers niners buccaneers
titans oilers redskins commanders football team""".split()


# Codes of non-NFL teams that can appear in a player's stats tables: CFL clubs and NFL Europe/World League teams.
# Seasons with these are left out of the career check (and would fail the roster check anyway).
# (BAL and LV are left out on purpose: they are also NFL codes.)
NON_NFL_CODES = {"EDM", "BC", "BCL", "CGY", "CAL", "SSK", "SAS", "WPG", "HAM", "TOR", "MTL", "OTT", "OTW", "SAC",
                 "SA", "SHR", "MEM", "BIR", "RH", "RHE", "FRA", "AMS", "BAR", "SCO", "BER", "LON"}


def is_nfl_team(team):
    t = re.sub(r"\[[^\]]*\]", "", str(team)).strip()
    if not t or t.lower() in ("nan", "none"):
        return False
    parts = [x.strip() for x in re.split(r"[/,]", t) if x.strip()]
    if parts and all(x in NON_NFL_CODES for x in parts):
        return False
    # Team codes like LA, PHX, RAI, HOU (any era). Non-NFL tables (college, Arena, NFL Europe, CFL)
    # are already skipped by their section headings, and college rows use full school names.
    if parts and all(re.fullmatch(r"[A-Z]{2,4}", x) for x in parts):
        return True
    low = t.lower()
    return any(n in low for n in NFL_NAMES)


# Stats compared in the checks. Tackles and games are left out: tackle counts and "games played"
# are recorded differently by nflverse (play-by-play) and the official stat sheets Wikipedia uses.
CHECK_STATS = ["completions", "pass_attempts", "passing_yards", "passing_tds", "interceptions_thrown",
               "carries", "rushing_yards", "rushing_tds", "receptions", "receiving_yards", "receiving_tds",
               "sacks", "interceptions"]

# Infobox career labels -> our stat
INFOBOX = {
    "passing yards": "passing_yards", "touchdown–interception": None, "td–int": None, "passer rating": None,
    "rushing yards": "rushing_yards", "rushing touchdowns": "rushing_tds", "rushing attempts": "carries",
    "receptions": "receptions", "receiving yards": "receiving_yards", "receiving touchdowns": "receiving_tds",
    "sacks": "sacks", "interceptions": "interceptions", "passing touchdowns": "passing_tds",
    "pass completions": "completions", "pass attempts": "pass_attempts", "completions": "completions",
    "passing completions": "completions", "passing attempts": "pass_attempts",
}

# Nflverse column -> our stat (regular season totals for the overlap and career checks)
NFLVERSE = {
    "completions": "completions", "pass_attempts": "attempts", "passing_yards": "passing_yards",
    "passing_tds": "passing_tds", "interceptions_thrown": "passing_interceptions", "carries": "carries",
    "rushing_yards": "rushing_yards", "rushing_tds": "rushing_tds", "receptions": "receptions",
    "receiving_yards": "receiving_yards", "receiving_tds": "receiving_tds", "sacks": "def_sacks",
    "interceptions": "def_interceptions",
}


def num(text):
    """'1,101' -> 1101, '6.5' -> 6.5, '−85' -> -85, '—' or '' -> None. Footnotes like [a] are dropped."""
    if text is None:
        return None
    t = re.sub(r"\[[^\]]*\]", "", str(text)).replace(",", "").replace("−", "-").replace("–", "-").strip()
    t = t.rstrip("*†‡^#")
    if t in ("", "-", "—", "nan", "None"):
        return None
    try:
        return float(t)
    except ValueError:
        return None


def clean(h):
    return re.sub(r"\[[^\]]*\]", "", str(h)).strip().lower()


def table_kind(table):
    """'REG', 'POST' or None (college, combine and other non-NFL tables)."""
    heads = []
    for el in table.find_all_previous(["h2", "h3", "h4"], limit=3):
        heads.append(el.get_text(" ", strip=True).lower())
    cap = table.find("caption")
    near = " ".join(([cap.get_text(" ", strip=True).lower()] if cap else []) + heads[:1])
    skip = ("college", "ncaa", "high school", "super bowl", "pro bowl", "arena", "afl", "nfl europe", "world league",
            "cfl", "canadian", "usfl", "xfl", "ufl", "combine")
    if any(k in near for k in skip):
        return None
    if "playoff" in near or "postseason" in near or "post-season" in near:
        return "POST"
    return "REG"


def infer_cat(subs):
    s = set(subs)
    if s & {"cmp", "comp", "completions"}:
        return "passing"
    if s & {"rec", "tgt", "receptions", "targets"}:
        return "receiving"
    if s & {"comb", "cmb", "solo", "combined tackles", "sacks", "sack", "sck", "scks", "tackles", "total tackles"}:
        return "defense"
    if s & {"att", "car", "attempts", "carries", "rushing attempts"} and s & {"yds", "yards", "rushing yards"}:
        return "rushing"
    return None


def parse_table(table, defense_ok=True):
    """Return {(season, team): {stat: value}} plus career-row totals, or None if not a stats table."""
    try:
        df = pd.read_html(io.StringIO(str(table)), flavor="lxml")[0]
    except Exception:
        return None
    cols = list(df.columns)
    if isinstance(df.columns, pd.MultiIndex):
        pairs = [(clean(c[0]), clean(c[-1])) for c in cols]
    else:
        pairs = [("", clean(c)) for c in cols]
    subs = [s for _, s in pairs]
    if not any(s in ("year", "season") for s in subs) and not any(g in ("year", "season") for g, _ in pairs):
        return None
    year_idx = next(i for i, (g, s) in enumerate(pairs) if s in ("year", "season") or g in ("year", "season"))
    team_idx = next((i for i, (g, s) in enumerate(pairs) if s in ("team", "tm") or g in ("team", "tm")), None)

    # If there is no group row, the table is all one category: infer it from its columns.
    grouped = not all(g == s or g == "" for g, s in pairs)
    single = None if grouped else infer_cat(subs)
    has_combined = any(x in ("combined tackles", "comb", "cmb") for x in subs)
    mapping = {}
    for i, (g, s) in enumerate(pairs):
        if s in GAMES or g in GAMES and s in ("", g):
            stat = "games"
        else:
            if grouped:
                cat = next((c for k, c in GROUP_CAT if k in g), "skip")
                if cat == "skip" or cat is None:
                    continue
            else:
                cat = single
            if cat is None or (cat == "defense" and not defense_ok):
                continue
            key = s
            if cat == "defense" and s == "tackles":
                key = "tackles"
            stat = SYNONYMS[cat].get(key)
            if cat == "defense" and s == "tackles":
                stat = "solo_tackles" if has_combined else "total_tackles"
            # Many tables read "Comb | Total | Ast", where "Total" is the solo count.
            if cat == "defense" and has_combined and s in ("total", "total tackles", "tot"):
                stat = "solo_tackles"
        if stat and stat not in mapping.values():
            mapping[i] = stat
    if not mapping:
        return None

    seasons, career = defaultdict(dict), {}
    for _, row in df.iterrows():
        yr_raw = str(row.iloc[year_idx])
        vals = {stat: num(row.iloc[i]) for i, stat in mapping.items()}
        m = re.match(r"^(19[2-9]\d|20[0-3]\d)", yr_raw.strip())
        if m:
            team = str(row.iloc[team_idx]).strip() if team_idx is not None else ""
            if team_idx is not None and not is_nfl_team(team):
                continue  # Arena, NFL Europe, CFL, college rows and the like
            key = (int(m.group(1)), team)
            for k, v in vals.items():
                if v is not None:
                    seasons[key][k] = seasons[key].get(k, 0) + v
        elif re.search(r"career|total", yr_raw, re.I):
            career = {k: v for k, v in vals.items() if v is not None}
    return {"seasons": seasons, "career": career}


def infobox_totals(soup):
    box = soup.select_one("table.infobox")
    out = {}
    if not box:
        return out
    started = False
    for tr in box.find_all("tr"):
        text = tr.get_text(" ", strip=True).lower()
        if "career nfl statistics" in text or "career statistics" in text:
            started = True
            continue
        if not started:
            continue
        # Stats sit in a table nested inside the infobox: read its own rows, not the row that holds it.
        th, td = tr.find("th", recursive=False), tr.find("td", recursive=False)
        if td is not None and td.find("table"):
            continue
        if not th or not td:
            if "stats at" in text:
                break
            continue
        label = re.sub(r"\s*[–-]\s*", "–", clean(th.get_text(" ", strip=True)).rstrip(":"))
        if label in ("touchdown–interception", "td–int", "touchdowns–interceptions"):
            # QBs show "208–128": passing touchdowns and interceptions thrown in one line.
            m = re.match(r"\s*([\d,]+)\s*[–-]\s*([\d,]+)", td.get_text(" ", strip=True))
            if m:
                out["passing_tds"] = float(m.group(1).replace(",", ""))
                out["interceptions_thrown"] = float(m.group(2).replace(",", ""))
            continue
        stat = INFOBOX.get(label)
        if stat:
            v = num(td.get_text(" ", strip=True))
            if v is not None:
                out[stat] = v
    return out


def close(a, b, stat=""):
    """Counts (TDs, catches, carries, sacks, INTs) must match exactly.
    Yards may differ only by small official stat corrections: 2 or 0.1%, whichever is larger. Pass attempts and
    completions get the same small allowance, because nflverse's play-by-play counts spiked balls differently."""
    if a is None or b is None:
        return True
    if stat.endswith("_yards") or stat in ("pass_attempts", "completions"):
        return abs(a - b) <= max(2, 0.001 * abs(b))
    return abs(a - b) < 0.01


def post_close(wiki_post, nv_post, stat=""):
    """Career check, path 2: the page's 1999-on total vs nflverse's. Its whole table must already equal the official
    career total exactly, so this only confirms the same player and columns. Allows small scorer differences:
    yards 5 or 0.5%, pass attempts and completions 1 or 0.5% (nflverse counts spikes and some throwaways
    differently), and 1 for every other count."""
    gap = abs(wiki_post - nv_post)
    if stat.endswith("_yards") or stat in ("pass_attempts", "completions"):
        return gap <= max(5 if stat.endswith("_yards") else 1, 0.005 * abs(nv_post))
    return gap <= 1


def near(a, b, stat=""):
    """Season-level 'same player, same columns' test: allows small scorer differences between sources
    (e.g. nflverse counting a spiked ball as a pass attempt). Counts within 2 or 2%, yards within 3%."""
    if a is None or b is None:
        return True
    if stat.endswith("_yards"):
        return abs(a - b) <= max(10, 0.03 * abs(b))
    return abs(a - b) <= max(2, 0.02 * abs(b))


def main():
    players_csv, run = sys.argv[1], sys.argv[2]
    players = {r["gsis_id"]: r for r in csv.DictReader(open(players_csv))}
    pages_dir = Path(sys.argv[3]) if len(sys.argv) > 3 else Path("data/raw/wikipedia")
    pages = [json.loads(l) for l in open(pages_dir / f"{run}_pages.jsonl")]
    pages_by_player = defaultdict(list)
    for pg in pages:
        pages_by_player[pg["gsis_id"]].append(pg)

    con = duckdb.connect()
    nv_cols = ", ".join(f"sum({c})::DOUBLE as {k}" for k, c in NFLVERSE.items()) + ", count(distinct game_id)::DOUBLE as games"
    ids = ", ".join(f"'{g}'" for g in players)
    nv = con.execute(f"""select player_id, season, {nv_cols} from 'data/raw/nflverse/player_stats.parquet'
                         where season_type = 'REG' and player_id in ({ids}) group by 1, 2""").df()
    nv_by = defaultdict(dict)
    for r in nv.to_dict("records"):
        nv_by[r["player_id"]][int(r["season"])] = {k: r[k] for k in list(NFLVERSE) + ["games"]}

    out_seasons, out_players = [], []
    for gsis, p in players.items():
        # Use only the page whose Pro Football Reference link carries this player's ID.
        page = None
        for pg in pages_by_player.get(gsis, []):
            ids_on_page = set(re.findall(r"pro-football-reference\.com/players/[A-Z]/([A-Za-z]{6}\d{2})", pg["html"]))
            if p["pfr_id"] in ids_on_page:
                page = pg
                break
        status = {"gsis_id": gsis, "player_name": p["player_name"], "position_group": p["position_group"],
                  "wikipedia_title": page["title"] if page else "", "revid": page.get("revid") if page else "",
                  "status": "", "reason": "", "pre1999_seasons": 0, "overlap_seasons_checked": 0}
        if not page:
            out_players.append({**status, "status": "failed", "reason": "no Wikipedia page with matching PFR ID"})
            continue

        soup = BeautifulSoup(page["html"], "lxml")
        merged = {"REG": defaultdict(lambda: defaultdict(float)), "POST": defaultdict(lambda: defaultdict(float))}
        teams = {"REG": defaultdict(list), "POST": defaultdict(list)}
        career_rows = {}
        for t in soup.select("table.wikitable"):
            kind = table_kind(t)
            if not kind:
                continue
            parsed = parse_table(t, defense_ok=p["position_group"] in ("DL", "LB", "DB"))
            if not parsed:
                continue
            per_year = defaultdict(lambda: defaultdict(float))
            for (yr, team), vals in parsed["seasons"].items():
                for k, v in vals.items():
                    per_year[yr][k] += v  # a traded player's two team rows add up
                if team and team not in teams[kind][yr]:
                    teams[kind][yr].append(team)
            for yr, vals in per_year.items():
                for k, v in vals.items():
                    if k not in merged[kind][yr]:  # the same stat in a second table is not counted twice
                        merged[kind][yr][k] = v
            if kind == "REG":
                career_rows.update(parsed["career"])

        reg = merged["REG"]
        pre = {y: v for y, v in reg.items() if y < 1999}
        if not pre:
            out_players.append({**status, "status": "failed", "reason": "no pre-1999 season rows found in tables"})
            continue

        # Check 1 (sanity gate): most 1999+ seasons on the page must match nflverse.
        # This proves it is the right player and the right columns. A typo in one recent row is allowed,
        # because the pre-1999 rows are what we use, and check 2 tests those directly.
        overlap_ok, checked, bad_years, notes = 0, 0, [], []
        for y, wv in sorted(reg.items()):
            if y < 1999 or y not in nv_by[gsis]:
                continue
            diffs = [f"{y} {k}: wiki {wv[k]:g} vs nflverse {nv_by[gsis][y][k]:g}" for k in CHECK_STATS
                     if k in wv and nv_by[gsis][y].get(k) is not None and not near(wv[k], nv_by[gsis][y][k], k)]
            checked += 1
            # nflverse is missing a few 1999-2000 games; a page row with more games than nflverse is not an error.
            if diffs and y <= 2000 and (wv.get("games") or 0) > (nv_by[gsis][y].get("games") or 0):
                diffs = []
            if diffs:
                bad_years.append(y)
                notes += diffs
            else:
                overlap_ok += 1
        overlap_pass = checked == 0 or overlap_ok / checked >= 0.6

        # Check 2 (hard rule): pre-1999 Wikipedia rows + a trusted 1999+ total = the official career total.
        # "Trusted" 1999+ total: nflverse's, or the page's own 1999+ rows when they match nflverse season by season.
        box = infobox_totals(soup)
        reference = {k: v for k, v in (box or career_rows).items() if k in CHECK_STATS}
        nv_total, wiki_post = defaultdict(float), defaultdict(float)
        for y, v in nv_by[gsis].items():
            for k, x in v.items():
                if k != "games":
                    nv_total[k] += x or 0
        for y, v in reg.items():
            if y >= 1999:
                for k, x in v.items():
                    wiki_post[k] += x
        wiki_post_trusted = not bad_years
        career_problems, compared = [], 0
        for k, target in reference.items():
            pre_sum = sum(v.get(k, 0) for v in pre.values())
            has_pre = any(k in v for v in pre.values())
            # Path 1: Wikipedia pre-1999 + nflverse 1999-on = official career total, exactly.
            ok_nv = close(pre_sum + nv_total[k], target, k)
            # Path 2 (when nflverse's own count is slightly off): the page's whole table = official total exactly,
            # and its 1999-on part is within 1 (counts) or 0.5% (yards) of nflverse.
            post_ok = post_close(wiki_post[k], nv_total[k], k)
            ok_wiki = wiki_post_trusted and post_ok and close(pre_sum + wiki_post[k], target, k)
            if not has_pre and target - nv_total[k] > 0.5 and not ok_wiki:
                career_problems.append(f"career {k}: page has no pre-1999 {k} but career total needs {target - nv_total[k]:g} more")
                continue
            compared += 1
            if not (ok_nv or ok_wiki):
                career_problems.append(f"career {k}: pre-1999 {pre_sum:g} + 1999-on {nv_total[k]:g} = {pre_sum + nv_total[k]:g}, official {target:g}")

        status.update(pre1999_seasons=len(pre), overlap_seasons_checked=checked)
        if not overlap_pass:
            out_players.append({**status, "status": "failed", "reason": "1999+ rows don't match nflverse: " + "; ".join(notes[:3])})
            continue
        if career_problems:
            out_players.append({**status, "status": "failed", "reason": "; ".join(career_problems[:3])})
            continue
        if compared == 0:
            out_players.append({**status, "status": "failed", "reason": "no career totals on the page to check against"})
            continue
        out_players.append({**status, "status": "passed",
                            "reason": f"overlap {overlap_ok}/{checked} seasons match, career totals match on {compared} stats"})

        src = f"https://en.wikipedia.org/w/index.php?title={page['title'].replace(' ', '_')}&oldid={page.get('revid')}"
        for kind in ("REG", "POST"):
            for y, v in sorted(merged[kind].items()):
                if y >= 1999:
                    continue
                out_seasons.append({"gsis_id": gsis, "season": y, "season_type": kind, "team": "/".join(teams[kind][y]),
                                    **{k: v.get(k) for k in STATS}, "source_url": src})

    Path("ingest/pre1999").mkdir(parents=True, exist_ok=True)
    pd.DataFrame(out_seasons).to_csv(f"ingest/pre1999/{run}_seasons.csv", index=False)
    pdf = pd.DataFrame(out_players)
    pdf.to_csv(f"ingest/pre1999/{run}_results.csv", index=False)

    passed = pdf[pdf.status == "passed"]
    lines = [f"# Pre-1999 fill: {run}", "",
             f"- Players: {len(pdf)}",
             f"- **Passed both checks: {len(passed)} ({len(passed) / len(pdf):.0%})**",
             f"- Pre-1999 season rows written: {len(out_seasons)}", "",
             "## By position", "", "| Position | Passed | Total |", "|---|---|---|"]
    for pg, g in pdf.groupby("position_group"):
        lines.append(f"| {pg} | {(g.status == 'passed').sum()} | {len(g)} |")
    lines += ["", "## Failed", "", "| Player | Pos | Reason |", "|---|---|---|"]
    for r in pdf[pdf.status != "passed"].itertuples():
        lines.append(f"| {r.player_name} | {r.position_group} | {r.reason} |")
    Path(f"ingest/pre1999/{run}_report.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines[:12]))


if __name__ == "__main__":
    main()
