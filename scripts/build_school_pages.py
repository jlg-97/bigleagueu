"""Static pages for search engines, one per school (/ohio-state), plus /schools, which lists them all.

Each page has the school's rank at every position, every active NFL player, career leaders, the NFL teams they play
for and a few questions answered from the data. Everything is worked out again on every deploy.
build_seo_pages.py decides which schools get a page and writes the sitemap, so run it first. From the repo root:
    python scripts/build_school_pages.py --data data/site --dist web/dist
"""
import argparse
import json
import re
from collections import Counter
from datetime import datetime
from pathlib import Path
from urllib.parse import quote_plus
from zoneinfo import ZoneInfo

import duckdb

from build_seo_pages import PING, SINGULAR, SITE, TOP_PLACE, e, footer, header, node_json, num, rows, school_color

# position group -> heading and the stat columns it shows (fct_player_season column, header, decimals).
# Same headers as the site's own tables. Every group has five, so the columns line up down the page.
REC = [("targets", "Tgt", 0), ("receptions", "Rec", 0), ("receiving_yards", "Rec Yds", 0), ("rec_ypg", "Yds/G", 1), ("receiving_tds", "Rec TD", 0)]
GROUPS = {
    "QB": ("Quarterbacks", [("passing_yards", "Pass Yds", 0), ("passing_tds", "Pass TD", 0), ("interceptions_thrown", "INT", 0), ("rushing_yards", "Rush Yds", 0), ("rushing_tds", "Rush TD", 0)]),
    "RB": ("Running backs", [("rushing_yards", "Rush Yds", 0), ("rushing_tds", "Rush TD", 0), ("receptions", "Rec", 0), ("receiving_yards", "Rec Yds", 0), ("receiving_tds", "Rec TD", 0)]),
    "WR": ("Wide receivers", REC),
    "TE": ("Tight ends", REC),
    "OL": ("Offensive line", []),
    "DL": ("Defensive line", [("total_tackles", "Tkl", 0), ("tackles_for_loss", "TFL", 0), ("sacks", "Sacks", 1), ("qb_hits", "QB Hits", 0), ("forced_fumbles", "FF", 0)]),
    "LB": ("Linebackers", [("total_tackles", "Tkl", 0), ("tackles_for_loss", "TFL", 0), ("sacks", "Sacks", 1), ("interceptions", "INT", 0), ("passes_defended", "PD", 0)]),
    "DB": ("Defensive backs", [("total_tackles", "Tkl", 0), ("tackles_for_loss", "TFL", 0), ("interceptions", "INT", 0), ("passes_defended", "PD", 0), ("forced_fumbles", "FF", 0)]),
    "SPEC": ("Special teams", []),
}
STAT_COLS = 5
CAREER = [
    ("Passing yards", "sum(passing_yards)", 0), ("Rushing yards", "sum(rushing_yards)", 0),
    ("Receiving yards", "sum(receiving_yards)", 0),
    ("Rushing + receiving TDs", "sum(coalesce(rushing_tds + receiving_tds, rushing_tds, receiving_tds))", 0),
    ("Sacks", "sum(sacks)", 1), ("Interceptions", "sum(interceptions)", 0),
]


def ordinal(n):
    return f"{n}{'th' if 11 <= n % 100 <= 13 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def plural(n, noun):
    return f"{num(n)} {noun}{'' if n == 1 else 's'}"


def possessive(name):
    return f"{name}'" if name.endswith("s") else f"{name}'s"


def and_list(items):
    return items[0] if len(items) == 1 else f"{', '.join(items[:-1])} and {items[-1]}"


def draft(p):
    if p["draft_round"] is None or p["draft_pick"] is None:
        return "Undrafted"
    return f"{p['draft_year']}, Rd {p['draft_round']} (No. {p['draft_pick']})"


def school_page(con, school, season, updated, css, built, teams, cards, paths):
    lit = school.replace("'", "''")
    info = rows(con, f"select * from dim_schools where school = '{lit}'")[0]
    color = school_color(info)
    path, conf = paths[school], info["conference"]
    cols = ["games", *dict.fromkeys(c for _, stats in GROUPS.values() for c, _, _ in stats if c != "rec_ypg")]
    players = rows(con, f"""
        with s as (select player_id, {', '.join(f'sum({c}) as {c}' for c in cols)},
                     {built['points']['O']}::DOUBLE as off_pts, {built['points']['D']}::DOUBLE as def_pts
                   from fct_player_season f where season = {season} and season_type = 'REG' group by 1)
        select p.*, s.* exclude (player_id),
          case when position_group in ('QB', 'RB', 'WR', 'TE') then off_pts
               when position_group in ('DL', 'LB', 'DB') then def_pts end as fantasy
        from dim_players p left join s using (player_id)
        where p.is_active and p.college = '{lit}' order by p.player_name""")
    for p in players:
        p["rec_ypg"] = p["receiving_yards"] / p["games"] if p["games"] and p["receiving_yards"] is not None else None
    n = len(players)
    by_count = rows(con, f"""
        with c as (select college, count(*) as n from dim_players
                   where is_active and college <> 'Unknown' group by 1)
        select rank() over (order by n desc) as place, count(*) over (partition by n) as tied, * from c
        qualify college = '{lit}'""")[0]
    total = rows(con, f"select count(*) as n from dim_players where college = '{lit}'")[0]["n"]

    # Rank at each position, from the same query as the site's home page.
    standings = {r["pos"]: r for r in cards if r["school"] == school}
    ranked = [(p, standings[p["v"]]) for p in built["positions"] if (standings.get(p["v"]) or {}).get("total", 0) > 0]
    best = sorted(ranked, key=lambda x: x[1]["place"])
    wins = [p["u"] for p, r in best if r["place"] == 1]
    if wins:
        verdict = f"is {and_list(wins)}"
    elif best and best[0][1]["place"] <= TOP_PLACE:
        verdict = f"is {ordinal(best[0][1]['place'])} at {best[0][0]['u']}"
    else:
        verdict = f"has {plural(n, 'active NFL player')}"
    plain = not best or best[0][1]["place"] > TOP_PLACE  # the verdict already gives the count
    where = {1: "the most of any school"}.get(by_count["place"], f"{ordinal(by_count['place'])} most of any school")
    if by_count["tied"] > 1:
        where = f"tied for {where}"
    where = f", {where}" if by_count["place"] <= TOP_PLACE else ""  # "150th most" says nothing
    lead = f"{school} has {plural(n, 'active NFL player')}{where}."
    if plain and best:
        lead = f"Its best rank is {ordinal(best[0][1]['place'])} at {best[0][0]['u']}, led by {best[0][1]['top_player']}".rstrip(".") + "."
    podium = [f"{ordinal(r['place'])} at {p['u']}" for p, r in best if 1 < r["place"] <= 5]
    also = f"Also {and_list(podium)}." if wins and podium else ""

    cards_html = "".join(f"""
      <a class="u-card sp-card" href="/{p['u'].lower()}" style="--sc:{color}">
        <span class="u-pos">{p['u']} · {e(p['label'])}</span>
        <strong class="u-winner"{f' style="color:{color}"' if r['place'] <= 3 else ''}>{ordinal(r['place'])}</strong>
        <span class="u-pts">{num(r['total'])} {'PPR' if p['ppr'] else 'fantasy'} pts · {r['players']} {e(p['noun'] if r['players'] != 1 else SINGULAR[p['noun']])}</span>
        <span class="u-star">Top: {e(r['top_player'])}, {num(r['top_value'])}</span>
      </a>""" for p, r in ranked)

    sections = ""
    for g, (label, _) in GROUPS.items():
        group = [p for p in players if p["position_group"] == g]
        if not group:
            continue
        group.sort(key=lambda p: (-p["fantasy"] if p["fantasy"] is not None else 9999, -(p["games"] or 0), p["player_name"]))
        stats = GROUPS[g][1]
        scored = g not in ("OL", "SPEC")
        pts = "PPR pts" if g in ("RB", "WR", "TE") else "Fantasy pts"
        # Groups without stats get one blank cell in place of the points and stat columns.
        blank = f'<td class="sp-blank" colspan="{STAT_COLS + 1}"></td>'
        heads = ["GP", pts, *(h for _, h, _ in stats)] if scored else ["GP"]
        sections += f'''
      <tbody><tr class="sp-group"><th scope="col">{e(label)} <span>{len(group)}</span></th><th scope="col">NFL team</th>{
            "".join(f'<th scope="col" class="num-col">{e(h)}</th>' for h in heads)}{"" if scored else blank}<th scope="col">Drafted</th></tr>'''
        for p in group:
            cells = [("GP", num(p["games"]), "")]
            if scored:
                cells.append((pts, num(p["fantasy"], 1), " lb-value"))
                cells += [(h, num(p[c], d), "") for c, h, d in stats]
            sections += f'''
      <tr style="--sc:{color}"><th scope="row" class="has-school">{e(p['player_name'])}<small>{e(p['position'])}</small></th>
        <td class="sp-team">{e(teams.get(p['latest_team'], p['latest_team'] or '–'))}</td>{
            "".join(f'<td class="num-col{k}" data-l="{e(h)}">{v}</td>' for h, v, k in cells)}{"" if scored else blank}<td class="muted-cell sp-draft">{e(draft(p))}</td></tr>'''
        sections += "\n      </tbody>"

    leaders, dagger = "", False
    tops = {}
    for label, sql, d in CAREER:
        top = rows(con, f"""
            select p.player_name, p.pre1999_status, {sql}::DOUBLE as v from fct_player_season
            join dim_players p using (player_id)
            where season_type = 'REG' and p.college = '{lit}' group by all having v > 0
            order by v desc, player_name limit 5""")
        if not top:
            continue
        tops[label] = top[0]
        dagger |= any(r["pre1999_status"] == "missing" for r in top)
        items = "".join(f"<li><span>{e(r['player_name'])}{'†' if r['pre1999_status'] == 'missing' else ''}</span><b>{num(r['v'], d)}</b></li>" for r in top)
        leaders += f'\n      <div class="card sp-leaders"><h3>{e(label)}</h3><ol>{items}</ol></div>'

    clubs = Counter(p["latest_team"] for p in players if p["latest_team"])
    club_list = "".join(f"<li>{e(teams.get(t, t))} <b>{c}</b></li>" for t, c in sorted(clubs.items(), key=lambda x: (-x[1], teams.get(x[0], x[0]))))
    most = max(clubs.values(), default=0)
    top_clubs = [f"the {teams.get(t, t)}" for t, c in sorted(clubs.items(), key=lambda x: teams.get(x[0], x[0])) if c == most]

    firsts = sorted((p for p in players if p["draft_round"] == 1), key=lambda p: p["draft_pick"])
    faq = [(f"How many {school} players are in the NFL?",
            f"{plural(n, 'active player')} who {'has' if n == 1 else 'have'} appeared in an NFL game{where}.")]
    if best and best[0][1]["place"] <= TOP_PLACE:
        p, r = best[0]
        faq.append((f"What position is {school} best known for in the NFL?",
                    f"Right now, {p['noun']}. {school} ranks {ordinal(r['place'])} at {p['u']} for {season}, led by {r['top_player']}".rstrip(".") + "."))
    if most > 1:
        faq.append((f"Which NFL team has the most {school} players?",
                    f"{and_list(top_clubs)[0].upper()}{and_list(top_clubs)[1:]}, with {most}{' each' if len(top_clubs) > 1 else ''}."))
    if firsts:
        faq.append((f"How many active {school} players were first-round picks?",
                    f"{len(firsts)}: " + firsts[0]["player_name"] + f" ({firsts[0]['draft_year']}), taken No. {firsts[0]['draft_pick']} overall." if len(firsts) == 1 else
                    f"{len(firsts)}. The highest {'pick was' if firsts[0]['draft_pick'] != firsts[1]['draft_pick'] else 'picks were'} "
                    + and_list([f"{p['player_name']} ({p['draft_year']})" for p in firsts if p["draft_pick"] == firsts[0]["draft_pick"]])
                    + f", taken No. {firsts[0]['draft_pick']} overall."))
    ld = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq]}
    title = f"{school} Players in the NFL ({season}): Full List and Stats | Big League U"
    ranks_section = f'''  <section class="table-section" aria-labelledby="ranks">
    <div class="table-head"><h2 id="ranks">{e(possessive(school))} rank at {'every position' if len(ranked) == len(built['positions']) else 'each position'}</h2><span class="hint">Fantasy points from active players with a game in {season}</span></div>
    <div class="sp-grid">{cards_html}
    </div>
  </section>''' if cards_html else ""
    career_section = f'''  <section class="table-section" aria-labelledby="career">
    <div class="table-head"><h2 id="career">NFL career leaders from {e(school)}</h2><span class="hint">Regular season</span></div>
    <div class="sp-grid">{leaders}
    </div>
    <p class="footnote">Players who retired before 1999 aren't included.{' † Stats before 1999 are missing, so the total runs low.' if dagger else ''}</p>
  </section>''' if leaders else ""
    clubs_section = f'''  <section class="table-section" aria-labelledby="clubs">
    <div class="table-head"><h2 id="clubs">Where they play</h2><span class="hint">Active players by NFL team</span></div>
    <ul class="sp-clubs">{club_list}</ul>
  </section>''' if club_list else ""
    # Other schools in the conference, biggest first.
    peers = rows(con, f"""select s.school, count(*) filter (where p.is_active) as n from dim_schools s
        join dim_players p on p.college = s.school where s.conference = '{conf.replace("'", "''")}' and s.school <> '{lit}'
        group by 1 order by 2 desc, 1""") if conf != "Other" else []
    peers = [r for r in peers if r["school"] in paths]
    peer_html = f'''
  <section class="table-section" aria-labelledby="peers">
    <div class="table-head"><h2 id="peers">More {e(conf)} schools</h2><span class="hint">Active NFL players</span></div>
    <ul class="sp-clubs">{"".join(f'<li><a href="/{paths[r["school"]]}">{e(r["school"])}</a> <b>{r["n"]}</b></li>' for r in peers)}</ul>
  </section>''' if peers else ""
    desc = f"{'All ' if n > 1 else ''}{plural(n, f'active {school} player')} in the NFL, with {season} stats, teams and draft picks. {school} {verdict}. Updated daily."
    live = f"/#/stats?s={quote_plus(school)}"

    return path, f"""<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#fff8e7">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{SITE}/{path}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Big League U">
<meta property="og:title" content="{e(f'{school} players in the NFL')}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{SITE}/{path}">
<meta property="og:image" content="{SITE}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="{css}">
<script type="application/ld+json">{json.dumps(ld).replace("</", "<\\/")}</script>
</head>
<body>
{header("Schools")}
<main class="wrap main">
  <div class="page-head"><div>
    <span class="lbl">{e(conf)}</span>
    <h1>{e(school)} players in the NFL</h1>
    <p class="sub">{season} regular season · updated {e(updated)}</p>
  </div></div>
  <section class="verdict">
    <p class="verdict-head"><span style="color:{color}">{e(school)}</span> {e(verdict)}</p>
    <p class="verdict-detail">{e(lead)} {e(also)}</p>
    <p class="verdict-formats">We track {plural(total, e(school) + " player")}, going back to 1999.</p>
  </section>
  <p class="seo-actions"><a class="seo-cta" href="{e(live)}">Explore {e(school)} stats</a>
    <span>Filter by position, season and NFL team.</span></p>
{ranks_section}
  <section class="table-section" aria-labelledby="active">
    <div class="table-head"><h2 id="active">{'Every active' if n > 1 else 'Active'} {e(school)} player</h2><span class="hint">{plural(n, "player")} · {season} regular season</span></div>
    <div class="table-scroll"><table class="t sp-t">
      {sections}
    </table></div>
    <p class="footnote">Fantasy points use common scoring: PPR on offense, IDP on defense. Offensive linemen and special teams don't score. Players count for the last college they played for. Team is each player's most recent one. Players who haven't appeared in an NFL game yet aren't listed.</p>
  </section>
{career_section}
{clubs_section}{peer_html}
  <section class="seo-faq">
    <h2>Questions</h2>
    {"".join(f"<h3>{e(q)}</h3><p>{e(a)}</p>" for q, a in faq)}
  </section>
</main>
{footer(updated)}
{PING % path}
</body>
</html>
"""


def index_page(con, season, updated, css, cards, paths, colors):
    """/schools: every school with a page, by conference, so people and search engines can reach them all."""
    best = {}
    for r in sorted(cards, key=lambda r: r["place"]):
        if r["total"] > 0 and r["place"] <= TOP_PLACE:
            best.setdefault(r["school"], f"{ordinal(r['place'])} at {r['pos']}U")
    groups = {}
    for r in rows(con, """select s.school, s.conference, count(*) filter (where p.is_active) as n from dim_schools s
                          join dim_players p on p.college = s.school group by all order by 3 desc, 1"""):
        if r["school"] in paths:
            groups.setdefault(r["conference"], []).append(r)
    total = lambda c: sum(r["n"] for r in groups[c])  # noqa: E731
    sections = "".join(f"""
  <section class="table-section">
    <div class="table-head"><h2>{e(conf if conf != "Other" else "Other schools")}</h2><span class="hint">{total(conf):,} active players</span></div>
    <div class="sp-index">{"".join(f'''
      <a class="u-sub" href="/{paths[r["school"]]}" style="--sc:{colors[r["school"]]}"><span class="u-sub-name">{e(r["school"])}</span><span class="u-sub-pts">{plural(r["n"], "player")}{" · " + best[r["school"]] if r["school"] in best else ""}</span></a>''' for r in groups[conf])}
    </div>
  </section>""" for conf in sorted(groups, key=lambda c: (c == "Other", -total(c))))
    desc = f"Active NFL players from {len(paths)} colleges, with {season} stats, position rankings and career leaders for each school. Updated daily."
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#fff8e7">
<title>NFL Players by College ({season}): Every School | Big League U</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{SITE}/schools">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Big League U">
<meta property="og:title" content="NFL players by college">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{SITE}/schools">
<meta property="og:image" content="{SITE}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="{css}">
</head>
<body>
{header("Schools")}
<main class="wrap main">
  <div class="page-head"><div>
    <span class="lbl">All schools</span>
    <h1>NFL players by college</h1>
    <p class="sub">{len(paths)} schools · {season} season · updated {e(updated)}</p>
  </div></div>{sections}
  <p class="footnote">Schools with at least 5 active NFL players or a top {TOP_PLACE} rank at any position. Conferences are today's.
    <a href="/#/stats">Search every school</a>.</p>
</main>
{footer(updated)}
{PING % "schools"}
</body>
</html>
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data/site")
    ap.add_argument("--dist", default="web/dist")
    args = ap.parse_args()
    data, dist = Path(args.data), Path(args.dist)
    css = "/" + re.search(r'href="\.?/?(assets/[^"]+\.css)"', (dist / "index.html").read_text()).group(1)
    meta = json.loads((data / "meta.json").read_text())
    stamp = datetime.fromisoformat(meta["data_as_of"].replace("Z", "+00:00")).astimezone(ZoneInfo("America/Los_Angeles"))
    con = duckdb.connect()
    for t in ("dim_players", "dim_schools", "fct_player_season"):
        con.execute(f"create view {t} as select * from read_parquet('{data / (t + '.parquet')}')")
    season = rows(con, node_json()["current"])[0]["season"]
    teams = dict(re.findall(r"\['(\w+)', '([^']+)'", Path("web/src/lib/nflTeams.js").read_text()))
    updated = f"{stamp:%B} {stamp.day}, {stamp.year}"
    built = node_json(str(season))
    home = json.loads((dist / "data" / "home.json").read_text())  # written by build_seo_pages.py
    cards, paths = home["rows"], home["pages"]
    colors = {r["school"]: school_color(r) for r in rows(con, "select school, color, alt_color from dim_schools")}

    def write(path, page):
        (dist / path).mkdir(parents=True, exist_ok=True)
        (dist / path / "index.html").write_text(page)

    for school in paths:
        write(*school_page(con, school, season, updated, css, built, teams, cards, paths))
    write("schools", index_page(con, season, updated, css, cards, paths, colors))
    print(f"Wrote {len(paths)} school pages and /schools")


if __name__ == "__main__":
    main()
