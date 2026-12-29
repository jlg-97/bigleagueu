# Pre-1999 seasons

> **License:** the season data in this folder and in `transform/seeds/pre1999_*.csv` is adapted from English
> Wikipedia player articles, written by Wikipedia's editors, and is shared under
> [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Each row's `source_url` links to the exact
> article revision used. Changes: season rows were read from the articles' tables, traded-team rows were summed,
> team codes were mapped to today's franchises, tackles before 1994 and tackles for loss were removed, and only
> players who passed the checks below were kept.

nflverse player stats start in 1999. This folder adds earlier seasons for players whose careers began before then,
taken from Wikipedia player pages and kept only if they pass three checks. It was run once; the results are committed
as dbt seeds, so the site never depends on Wikipedia.

## Checks
1. **Right player, right columns:** the page's 1999+ seasons match nflverse within small scorer differences.
2. **Exact career totals:** pre-1999 Wikipedia seasons + 1999+ totals = the official career totals in the page's infobox
   (counts exact; yards, pass attempts and completions within 2 or 0.1%, since nflverse counts spiked balls
   differently). For quarterbacks this covers attempts, completions, yards, touchdowns and interceptions.
3. **NFL roster:** every pre-1999 season matches an NFL roster spot that year in nflverse's rosters.

Players who fail any check get no pre-1999 stats and are marked missing (a dagger on the site).

## Files
- `all_players.csv` players whose careers began before 1999 (QB, RB, WR, TE, DL, LB, DB)
- `fetch_pages.py` matches each player to his Wikipedia page by Pro Football Reference ID and downloads it once
- `parse_pages.py` reads the season tables and runs checks 1 and 2 (`full_report.md` has the results)
- `build_seed.py` runs check 3, maps old team codes to today's franchises, writes `transform/seeds/pre1999_*.csv`

## Re-running (not needed for normal updates)
```bash
pip install beautifulsoup4 lxml pandas duckdb
python ingest/pre1999/fetch_pages.py ingest/pre1999/all_players.csv full "/Users/jg/Projects/Big League U/wikipedia"
python ingest/pre1999/parse_pages.py ingest/pre1999/all_players.csv full "/Users/jg/Projects/Big League U/wikipedia"
python ingest/pre1999/build_seed.py
```
Raw pages are archived outside git. Wikipedia text is CC BY-SA 4.0; each seed row links to the exact page revision used.
