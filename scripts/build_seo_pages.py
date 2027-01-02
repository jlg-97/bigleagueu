"""Static pages for search engines: /wru, /rbu, /qbu, /teu, /dlu, /lbu and /dbu.

The site itself draws everything with JavaScript after the page loads, so search engines see almost nothing.
These pages are plain HTML with the same rankings the live site shows, rebuilt on every deploy. The script
also writes sitemap.xml, puts a short text summary into the home page for search engines (the app
replaces it as soon as it loads), and saves the home page's "Position U right now" cards to data/home.json,
so the cards show up before the in-browser database has finished loading.

build_school_pages.py runs next and adds the school pages (/ohio-state). This script decides which schools get one,
so its links, the sitemap and home.json agree with them.

Run after `npm run build`, from the repo root:
    python scripts/build_seo_pages.py --data data/site --dist web/dist
"""
import argparse
import html
import json
import re
import subprocess
import unicodedata
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from zoneinfo import ZoneInfo
from pathlib import Path

import duckdb

SITE = "https://bigleagueu.com"
NAV = [("Stats", "/#/stats"), ("Compare", "/#/compare"), ("Position U", "/#/u"), ("Schools", "/schools"), ('About<span class="nav-long"> / FAQ</span>', "/#/about")]
KOFI = "https://ko-fi.com/bigleagueu"
LOGO = (
    '<svg width="{s}" height="{s}" viewBox="0 0 100 100" aria-hidden="true">'
    '<rect x="18" y="22" width="10" height="58" rx="2" fill="#1d3557"/>'
    '<rect x="32" y="50" width="10" height="30" rx="2" fill="#1d3557"/>'
    '<rect x="46" y="58" width="10" height="22" rx="2" fill="#1d3557"/>'
    '<rect x="60" y="50" width="10" height="30" rx="2" fill="#1d3557"/>'
    '<rect x="74" y="12" width="10" height="68" rx="2" fill="#BB0000"/></svg>'
)
e = html.escape
SINGULAR = {"quarterbacks": "quarterback", "running backs": "running back", "receivers": "receiver",
            "tight ends": "tight end", "defensive linemen": "defensive lineman", "linebackers": "linebacker",
            "defensive backs": "defensive back"}


# --- School colors, same rule as web/src/lib/colors.js: darken until readable on white ---------------------
def _lin(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _readable(hex_color):
    rgb = [int(hex_color[i:i + 2], 16) for i in (1, 3, 5)]
    for _ in range(20):
        r, g, b = (_lin(max(0, min(255, round(v)))) for v in rgb)
        if 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 4.5:
            break
        rgb = [v * 0.9 for v in rgb]
    return "#" + "".join(f"{max(0, min(255, round(v))):02x}" for v in rgb)


def school_color(info):
    for c in (info or {}).get("color"), (info or {}).get("alt_color"):
        if isinstance(c, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", c):
            return _readable(c)
    return "#1d3557"


# --- Formatting --------------------------------------------------------------------------------------------
def rounded(v, decimals=0):
    """Round halves up, the way the browser shows numbers, so the two never disagree (370.5 is 371)."""
    return float(Decimal(str(v)).quantize(Decimal(1).scaleb(-decimals), rounding=ROUND_HALF_UP))


def num(v, decimals=0):
    return f"{rounded(v, decimals):,.{decimals}f}" if v is not None else "–"


def margin(a, b):
    """How far ahead a is, worked out from the numbers as shown (1,314 and 918 are 396 apart)."""
    return num(rounded(a) - rounded(b))


def lead(a, b, name):
    return f", just ahead of {name}" if rounded(a) == rounded(b) else f", {margin(a, b)} more than {name}"


def node_json(*args):
    out = subprocess.run(["node", "web/scripts/seo-queries.mjs", *args], check=True, capture_output=True, text=True)
    return json.loads(out.stdout)


def rows(con, sql):
    r = con.execute(sql)
    cols = [d[0] for d in r.description]
    return [dict(zip(cols, row)) for row in r.fetchall()]


# --- Which schools get a page -------------------------------------------------------------------------------
MIN_ACTIVE = 5   # a school needs this many active players...
TOP_PLACE = 25   # ...or a place this high at any position (the rankings show 25)
# Addresses already in use (see infra/domain.tf), which no school may take.
RESERVED = {"schools", "stats", "compare", "u", "position-u", "leaders", "leaderboard", "about", "faq", "terms", "privacy",
            "assets", "data", "api", "404", "qbu", "rbu", "wru", "teu", "dlu", "lbu", "dbu"}


def slug(school):
    s = unicodedata.normalize("NFKD", school).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", re.sub(r"[&'.]", "", s)).strip("-")


def school_paths(con, cards):
    """{school: address} for every school that gets a page. cards: the home query's rows (every school and position)."""
    ranked = {r["school"] for r in cards if r["total"] > 0 and r["place"] <= TOP_PLACE}
    paths = {}
    for r in rows(con, """select s.school, count(*) filter (where p.is_active) as active
                          from dim_schools s join dim_players p on p.college = s.school
                          where s.school <> 'Unknown' group by 1 order by 1"""):
        if r["active"] >= MIN_ACTIVE or r["school"] in ranked:
            path = slug(r["school"])
            if not path or path in RESERVED or path in paths.values():
                raise SystemExit(f"Two pages would share the address /{path} ({r['school']})")
            paths[r["school"]] = path
    return paths


# --- Page parts ---------------------------------------------------------------------------------------------
def header(active="Position U"):
    links = "".join(f'<a class="nav-link{" active" if l == active else ""}" href="{h}">{l}</a>' for l, h in NAV)
    return f"""<header class="site-header"><div class="wrap header-row">
  <a href="/" class="brand" aria-label="Big League U">{LOGO.format(s=30)}<span>Big League <span class="u">U</span></span></a>
  <nav aria-label="Main" class="nav">{links}</nav>
  <div class="header-right"><a class="coffee" href="{KOFI}" target="_blank" rel="noopener noreferrer">Buy me coffee</a></div>
</div></header>"""


def footer(updated):
    return f"""<footer class="site-footer">
  <div class="wrap footer-legal">
    <p>Stats from <a href="https://github.com/nflverse">nflverse</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)
    and <a href="https://collegefootballdata.com">CollegeFootballData.com</a>, with pre-1999 seasons from
    <a href="https://en.wikipedia.org">Wikipedia</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>).
    <a href="/#/about">Full sources</a>. Not affiliated with or endorsed by the NFL, its teams, the NCAA or any college.
    Team and school names and colors are used only to identify them. Stats may lag official sources.</p>
    <p class="footer-legal-links"><a href="/schools">All schools</a> · <a href="/#/terms">Terms of Use</a> · <a href="/#/privacy">Privacy</a> ·
    <a href="mailto:contact@bigleagueu.com">contact@bigleagueu.com</a></p>
    <p>Data as of {e(updated)} · © {datetime.now().year} Big League U</p>
  </div>
</footer>"""


# Counts a view of this page the same cookie-free way the app does (see web/src/lib/ping.js).
PING = """<script>
(function(){try{if(/^(localhost|127\\.|\\[::1\\])/.test(location.hostname))return;var p={v:'1',t:'view',p:'%s'};var h=document.referrer&&new URL(document.referrer).hostname.replace(/^www\\./,'');
if(h&&h!==location.hostname.replace(/^www\\./,''))p.r=h;var u='/api/p?'+new URLSearchParams(p);
if(!(navigator.sendBeacon&&navigator.sendBeacon(u)))fetch(u,{method:'POST',keepalive:true});}catch(x){}})();
</script>"""


def position_page(pos, ranked, all_pos, season, updated, css, colors, paths):
    u, noun, label = pos["u"], pos["noun"], pos["label"]
    slug = u.lower()
    a, b = ranked[0], ranked[1] if len(ranked) > 1 else None
    unit = "PPR points" if pos["ppr"] else "fantasy points"
    color = lambda r: colors.get(r["name"], "#1d3557")  # noqa: E731

    verdict = f"{a['name']} is {u} in {season}"
    detail = (f"Its {a['players']} active NFL {noun} have {num(a['fantasy'])} {unit} this regular season"
              + (lead(a["fantasy"], b["fantasy"], b["name"]) if b else "") + ".")
    formats = ""
    if pos["ppr"] and b:
        leaders = {s: max(ranked, key=lambda r: r[f"alt_{s}"] or 0)["name"] for s in ("ppr", "half", "std")}
        if len(set(leaders.values())) == 1:
            formats = "It leads in PPR, .5 PPR and 0 PPR scoring."
        else:
            formats = f"Leader by scoring: PPR {leaders['ppr']} · .5 PPR {leaders['half']} · 0 PPR {leaders['std']}."

    faq = [
        (f"Who is {u} right now?", f"{verdict}. {detail} {formats}".strip()),
        (f"How is {u} decided?",
         f"Each school gets the fantasy points of its active NFL {noun} for the {season} regular season. {pos['note']}"),
    ]
    if b:
        faq.append((f"Is {a['name']} or {b['name']} {u}?",
                    f"{a['name']}, {'by a hair' if rounded(a['fantasy']) == rounded(b['fantasy']) else 'by ' + margin(a['fantasy'], b['fantasy']) + ' ' + unit} in {season}. {a['name']}'s top {SINGULAR.get(noun, noun)} is "
                    f"{a['top_player']} ({num(a['top_value'], 1)}); {b['name']}'s is {b['top_player']} ({num(b['top_value'], 1)})."))
    faq.append((f"Which school is {u} all-time?",
                "Career totals rank differently. Open the interactive rankings, then set Season to Career and Players "
                "to All-time under More stats & filters."))
    ld = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": ans}} for q, ans in faq]}

    def school_name(r):
        name, path = e(r["name"]), paths.get(r["name"])
        return f'<a class="lb-name" href="/{path}">{name}</a>' if path else f'<span class="lb-name">{name}</span>'

    peak = max(r["fantasy"] for r in ranked) or 1
    cols = pos["columns"]
    body_rows = "".join(f"""
      <tr>
        <td class="lb-rank">{i}</td>
        <th scope="row" class="has-school" style="--sc:{color(r)}">{school_name(r)}<small>{e(r['conference'] or '')}</small></th>
        <td class="lb-bar" aria-hidden="true"><div style="width:{max(0, r['fantasy'] / peak) * 100:.1f}%;background:{color(r)}"></div></td>
        {''.join(f'<td class="num-col {"lb-value" if c["key"] == "fantasy" else "muted-cell"}">{num(r[c["key"]], c["decimals"])}</td>' for c in cols)}
        <td class="lb-top">{e(r['top_player'])}<small>{num(r['top_value'], 1)}</small></td>
      </tr>""" for i, r in enumerate(ranked, 1))
    pills = "".join(f'<a class="pill{" on" if p["v"] == pos["v"] else ""}" href="/{p["u"].lower()}">{p["u"]}</a>' for p in all_pos)
    faq_html = "".join(f"<h3>{e(q)}</h3><p>{e(ans)}</p>" for q, ans in faq)
    title = f"Who Is {u}? NFL {label.title()} Ranked by College ({season}) | Big League U"
    desc = f"{verdict}: {detail} See the top {len(ranked)} schools, updated daily."
    live = f"/#/u?pos={pos['v']}"

    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#fff8e7">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{SITE}/{slug}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Big League U">
<meta property="og:title" content="{e(f'Who is {u}? {verdict}.')}">
<meta property="og:description" content="{e(detail)}">
<meta property="og:url" content="{SITE}/{slug}">
<meta property="og:image" content="{SITE}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="{css}">
<script type="application/ld+json">{json.dumps(ld).replace("</", "<\\/")}</script>
</head>
<body>
{header()}
<main class="wrap main">
  <div class="page-head"><div>
    <span class="lbl">Position U</span>
    <h1>Who is {u}?</h1>
    <p class="sub">{e(label)} · active NFL players · {season} regular season · updated {e(updated)}</p>
  </div></div>
  <section class="verdict">
    <p class="verdict-head"><span style="color:{color(a)}">{e(a['name'])}</span> is {u}</p>
    <p class="verdict-detail">{e(detail)}</p>
    {f'<p class="verdict-formats">{e(formats)}</p>' if formats else ''}
  </section>
  <p class="seo-actions"><a class="seo-cta" href="{live}">Compare these schools yourself</a>
    <span>Change the scoring, season, NFL team and more in the interactive rankings.</span></p>
  <nav class="pills" aria-label="Other positions">{pills}</nav>
  <section class="table-section" aria-label="Rankings">
    <div class="table-head"><h2>Top {len(ranked)} schools for {e(noun)}</h2><span class="hint">{season} regular season, active players</span></div>
    <div class="table-scroll"><table class="t lb">
      <thead><tr><th scope="col" class="lb-rank">#</th><th scope="col">School</th><th scope="col" class="lb-bar" aria-hidden="true"></th>
        {''.join(f'<th scope="col" class="num-col{" ranked" if c["key"] == "fantasy" else ""}">{e(c["label"])}</th>' for c in cols)}
        <th scope="col">Top player</th></tr></thead>
      <tbody>{body_rows}
      </tbody>
    </table></div>
    <p class="footnote">{e(pos['note'])}</p>
  </section>
  <section class="seo-faq">
    <h2>Questions</h2>
    {faq_html}
  </section>
</main>
{footer(updated)}
{PING % slug}
</body>
</html>
"""


def home_summary(winners, season):
    items = "".join(
        f'<li><a href="/{p["u"].lower()}">Who is {p["u"]}?</a> {e(r["name"])}, {num(r["fantasy"])} '
        f'{"PPR points" if p["ppr"] else "fantasy points"} from its active NFL {e(p["noun"])} ({season}).</li>'
        for p, r in winners)
    return (f'<main class="wrap main seo-summary"><h1>Which college really produces NFL talent?</h1>'
            f'<p>NFL players, traced back to their colleges. Rank and compare schools by position, team and season.</p>'
            f'<h2>Position U right now</h2><ul>{items}</ul><p><a href="/schools">NFL players by college</a></p></main>')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data/site")
    ap.add_argument("--dist", default="web/dist")
    args = ap.parse_args()
    data, dist = Path(args.data), Path(args.dist)

    index_path = dist / "index.html"
    index = index_path.read_text()
    css = re.search(r'href="\.?/?(assets/[^"]+\.css)"', index)
    if not css:
        raise SystemExit("Couldn't find the site's stylesheet in web/dist/index.html. Run npm run build first.")
    css = "/" + css.group(1)

    meta = json.loads((data / "meta.json").read_text())
    stamp = datetime.fromisoformat(meta["data_as_of"].replace("Z", "+00:00")).astimezone(ZoneInfo("America/Los_Angeles"))
    updated = f"{stamp:%B} {stamp.day}, {stamp.year}"

    con = duckdb.connect()
    for t in ("dim_players", "dim_schools", "fct_player_season"):
        con.execute(f"create view {t} as select * from read_parquet('{data / (t + '.parquet')}')")
    season = rows(con, node_json()["current"])[0]["season"]
    built = node_json(str(season))
    positions = built["positions"]
    colors = {r["school"]: school_color(r) for r in rows(con, "select school, color, alt_color from dim_schools")}

    cards = rows(con, built["home"])
    paths = school_paths(con, cards)

    winners = []
    for pos in positions:
        ranked = rows(con, pos["sql"])
        if not ranked:
            print(f"No rows for {pos['u']}, skipping")
            continue
        out = dist / pos["u"].lower() / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(position_page(pos, ranked, positions, season, updated, css, colors, paths))
        winners.append((pos, ranked[0]))
        print(f"{pos['u']}: {ranked[0]['name']} ({ranked[0]['fantasy']:,.0f}) -> {out}")

    # The home page's cards, worked out by the site's own query, so the page can show them right away.
    # Same data and code as the live site; it's rebuilt and uploaded with the data on every deploy.
    for r in cards:
        r["color"] = colors.get(r["school"], "#1d3557")
    (dist / "data").mkdir(parents=True, exist_ok=True)
    (dist / "data" / "home.json").write_text(json.dumps(
        {"data_as_of": meta["data_as_of"], "season": season, "rows": cards, "pages": paths}, default=float))
    print(f"Wrote home page cards ({len(cards)} rows) -> {dist / 'data' / 'home.json'}")

    # Home page text for search engines, inside the element the app takes over.
    index = re.sub(r'<div id="root">.*?</div>', lambda m: f'<div id="root">{home_summary(winners, season)}</div>',
                   index, count=1, flags=re.S)
    index_path.write_text(index)

    lastmod = stamp.date().isoformat()
    urls = [f"{SITE}/"] + [f"{SITE}/{p['u'].lower()}" for p, _ in winners]
    urls += [f"{SITE}/schools"] + [f"{SITE}/{p}" for p in paths.values()]
    (dist / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join(f"  <url><loc>{u}</loc><lastmod>{lastmod}</lastmod><changefreq>daily</changefreq></url>\n" for u in urls)
        + "</urlset>\n")
    print(f"Wrote {len(winners)} position pages, home page summary and sitemap ({len(urls)} URLs)")


if __name__ == "__main__":
    main()
