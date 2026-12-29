"""Step 1-2 of the pre-1999 fill: find each player's Wikipedia page by ID and download it once.

Matching is by ID, never by name alone:
  1. Pro Football Reference ID  (nflverse pfr_id)  -> Wikidata -> English Wikipedia article
  2. ESPN NFL ID (nflverse espn_id, Wikidata P3686) -> same
  3. Only if both fail: a Wikipedia search by name. Those pages are saved as *candidates*
     and must pass the college/years and stats checks later before anything is used.

Output (kept outside git, in the folder you pass as <pages dir>):
  <pages dir>/<run>_pages.jsonl   one line per player page (title, revision id, HTML)
  <pages dir>/<run>_matches.csv   how each player was matched

Run from the repo root:
  python ingest/pre1999/fetch_pages.py <players.csv> <run name> [<pages dir>]
Safe to re-run: players already downloaded are skipped, so an interrupted run picks up where it stopped.
Uses only the Python standard library.
"""
import csv
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

UA = "bigleagueu-pre1999/1.0 (https://github.com/jlg-97/bigleagueu; one-time historical stats build)"
WD_API = "https://www.wikidata.org/w/api.php"
WD_SPARQL = "https://query.wikidata.org/sparql"
WP_API = "https://en.wikipedia.org/w/api.php"
ESPN_PROP = "P3686"
PAUSE = 0.5  # seconds between Wikipedia requests, to be polite


def get_json(url, params=None, retries=3):
    if params:
        url = f"{url}?{urllib.parse.urlencode(params)}"
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception as e:  # network hiccup or rate limit: wait and retry
            if attempt == retries - 1:
                raise
            print(f"  retrying after error: {e}")
            time.sleep(5 * (attempt + 1))


def find_pfr_property():
    """Look up Wikidata's 'Pro Football Reference player ID' property instead of hard-coding it."""
    for term in ["Pro Football Reference player ID", "Pro-Football-Reference.com player ID"]:
        res = get_json(WD_API, {"action": "wbsearchentities", "search": term, "type": "property",
                                "language": "en", "limit": 10, "format": "json"})
        for p in res.get("search", []):
            label = (p.get("label") or "").lower().replace("-", " ")
            if "pro football reference" in label and "player" in label and "college" not in label:
                print(f"Using Wikidata property {p['id']} ({p.get('label')}) for PFR IDs")
                return p["id"]
    raise SystemExit("Could not find the Pro Football Reference property on Wikidata.")


def sparql_titles(prop, ids):
    """Map external IDs to English Wikipedia titles through Wikidata."""
    out = {}
    ids = [i for i in ids if i]
    for start in range(0, len(ids), 200):
        chunk = ids[start:start + 200]
        values = " ".join(json.dumps(i) for i in chunk)
        q = f"""SELECT ?id ?title WHERE {{
  VALUES ?id {{ {values} }}
  ?item wdt:{prop} ?id .
  ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title .
}}"""
        res = get_json(WD_SPARQL, {"query": q, "format": "json"})
        for b in res["results"]["bindings"]:
            out[b["id"]["value"]] = b["title"]["value"]
        time.sleep(1)
    return out


def search_titles(name, limit=3):
    res = get_json(WP_API, {"action": "query", "list": "search", "srsearch": f'"{name}" American football',
                            "srlimit": limit, "format": "json"})
    return [h["title"] for h in res.get("query", {}).get("search", [])]


def fetch_page(title):
    res = get_json(WP_API, {"action": "parse", "page": title, "prop": "text|revid|displaytitle",
                            "redirects": 1, "formatversion": 2, "format": "json"})
    p = res.get("parse")
    if not p:
        return None
    return {"title": p["title"], "revid": p.get("revid"), "html": p["text"]}


def main():
    if len(sys.argv) < 3:
        raise SystemExit("Usage: python ingest/pre1999/fetch_pages.py <players.csv> <run name> [<pages dir>]")
    players = list(csv.DictReader(open(sys.argv[1])))
    run = sys.argv[2]
    out_dir = Path(sys.argv[3]) if len(sys.argv) > 3 else Path("data/raw/wikipedia")
    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"{len(players)} players. Matching by ID through Wikidata...")
    pfr_prop = find_pfr_property()
    by_pfr = sparql_titles(pfr_prop, [p["pfr_id"] for p in players])
    by_espn = sparql_titles(ESPN_PROP, [p["espn_id"] for p in players])

    pages_path = out_dir / f"{run}_pages.jsonl"
    done = set()
    if pages_path.exists():  # resume an interrupted run
        done = {json.loads(l)["gsis_id"] for l in open(pages_path)}
        print(f"Resuming: {len(done)} players already downloaded.")

    matches = []
    with open(pages_path, "a") as fh:
        for i, p in enumerate(players, 1):
            if p["gsis_id"] in done:
                continue
            if p["pfr_id"] in by_pfr:
                method, candidates = "pfr_id", [by_pfr[p["pfr_id"]]]
            elif p["espn_id"] in by_espn:
                method, candidates = "espn_id", [by_espn[p["espn_id"]]]
            else:
                method, candidates = "name_search", search_titles(p["player_name"])
                time.sleep(PAUSE)
            kept = ""
            # Keep the first candidate whose Pro Football Reference link carries this player's ID.
            for title in candidates:
                try:
                    page = fetch_page(title)
                except Exception as e:
                    print(f"  failed: {title}: {e}")
                    page = None
                time.sleep(PAUSE)
                if page and f"/{p['pfr_id']}." in page["html"]:
                    fh.write(json.dumps({"gsis_id": p["gsis_id"], "method": method, **page}) + "\n")
                    kept = page["title"]
                    break
            matches.append({"gsis_id": p["gsis_id"], "player_name": p["player_name"], "method": method,
                            "titles": kept or "NOT FOUND: " + "|".join(candidates)})
            if i % 25 == 0:
                print(f"  {i}/{len(players)} players")

    found = sum(1 for m in matches if not m["titles"].startswith("NOT FOUND"))
    print(f"This run: {found} of {len(matches)} players matched to a page with their PFR ID.")

    with open(out_dir / f"{run}_matches.csv", "a" if done else "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=["gsis_id", "player_name", "method", "titles"])
        if not done:
            w.writeheader()
        w.writerows(matches)
    print("Done.")


if __name__ == "__main__":
    main()
