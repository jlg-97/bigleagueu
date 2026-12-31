# Data sources, licenses and credits

Big League U combines data from the sources below. The code in this repository is separate from this data:
each dataset keeps its own license and terms.

| Source | What we use | License or terms | How we credit it |
|---|---|---|---|
| [nflverse](https://github.com/nflverse/nflverse-data) | Players, rosters, weekly player stats (1999 on), snap counts (2013 on, for games played), draft picks, Pro Bowls and All-Pros | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Site footer and About page, this file |
| [Pro Football Reference](https://www.pro-football-reference.com) | Draft, Pro Bowl, All-Pro and snap count data, as redistributed by nflverse | Received through nflverse; nothing is downloaded from Sports Reference sites | About page, this file |
| [CollegeFootballData.com](https://collegefootballdata.com) | Each school's current conference, classification, colors, mascot and alternate names (`/teams`) | [CFBD Terms of Use](https://collegefootballdata.com/terms); attribution optional, commercial use allowed | "Data provided by CollegeFootballData.com" on the About page, site footer |
| [English Wikipedia](https://en.wikipedia.org) | Pre-1999 regular season stats from player articles, and player lines for the 3 games of 1999-2000 that nflverse lacks | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Site footer and About page; every row links to the article revision used |
| [Wikidata](https://www.wikidata.org) | ESPN IDs used to find players' Wikipedia articles | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | This file (not required) |

## Changes we make

The numbers on the site are our own calculations: players are matched to colleges and schools, weekly stats are
totaled into seasons and careers, older team codes are mapped to today's franchises, and pre-1999 Wikipedia seasons
are kept only when they pass the checks in [`ingest/pre1999/README.md`](ingest/pre1999/README.md).

## Share-alike data

`transform/seeds/pre1999_seasons.csv`, `transform/seeds/pre1999_players.csv`,
`transform/seeds/missing_game_stats.csv` and the season files in `ingest/pre1999/` and `ingest/missing_games/` are
adapted from Wikipedia and are shared under **CC BY-SA 4.0**. Anyone may reuse them under the
same license, crediting Wikipedia's editors via the `source_url` links.

## Not used

No data is scraped from Pro Football Reference or other Sports Reference sites, NFL.com, ESPN or team sites. Raw
CollegeFootballData responses are not published; only the derived school table the site needs is served. The
CollegeFootballData API key is kept in a GitHub Actions secret and a local `.env` file, never in the repo or site.

## Trademarks

Big League U is not affiliated with or endorsed by the NFL, its teams, the NCAA, any conference or any college. Team
and school names, abbreviations and colors are used only to identify them. No team, league or school logos are used.

## Software and fonts

Built with [DuckDB](https://duckdb.org) and DuckDB-WASM (MIT), [dbt](https://www.getdbt.com) (Apache 2.0),
[React](https://react.dev) (MIT), [Vite](https://vite.dev) (MIT), [nflreadpy](https://github.com/nflverse/nflreadpy)
(MIT), [Polars](https://pola.rs) (MIT), Beautiful Soup (MIT) and pandas (BSD 3-Clause). Fonts are
[Inter](https://rsms.me/inter/) and [Space Grotesk](https://github.com/floriankarsten/space-grotesk), both under the
SIL Open Font License, bundled with the site through Fontsource.
