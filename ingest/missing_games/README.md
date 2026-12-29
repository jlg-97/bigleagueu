# Missing 1999-2000 games

> **License:** `transform/seeds/missing_game_stats.csv` and `unlocked_pre1999_seasons.csv` are adapted from English
> Wikipedia player articles, written by Wikipedia's editors, and are shared under
> [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Each row's `source_url` links to the exact
> article revision used. Changes: each filled game is a player's Wikipedia season row minus nflverse's total for
> that season.

nflverse has no player stats for 3 regular season games: 1999 week 1 BAL at STL, 2000 week 3 SD at KC and 2000 week 6
BUF at MIA. For example, Kurt Warner's 1999 season showed 4,044 passing yards instead of the official 4,353.

`fill_missing_games.py` adds a player's line for a missing game only if his Wikipedia season row, minus nflverse's
total for that season, gives a game line that makes his career add up to his official career totals (the same two
paths as the pre-1999 career check). Anyone who can't be proven keeps nflverse's numbers and is listed in `report.md`.

It also helps the pre-1999 fill: some players failed that check only because nflverse was missing this game. If they
pass once the game is filled, their pre-1999 seasons are written to `unlocked_pre1999_seasons.csv`, and
`build_seed.py` adds them after the usual NFL roster check.

## Running it (one time, from the repo root)

```bash
pip install beautifulsoup4 lxml pandas duckdb nflreadpy
python ingest/missing_games/fill_missing_games.py candidates
python ingest/pre1999/fetch_pages.py ingest/missing_games/candidates.csv missing "/Users/jg/Projects/Big League U/wikipedia"
python ingest/missing_games/fill_missing_games.py check "/Users/jg/Projects/Big League U/wikipedia"
python ingest/pre1999/build_seed.py
```

If nflverse ever adds one of these games, its own stats are used and the filled rows for that game are ignored.
