# Big League U

**Which college really produces NFL talent?** Big League U tracks the NFL stats of every college football program's alumni, so you can settle debates like "Wide Receiver U" with data.

**Live site: [bigleagueu.com](https://bigleagueu.com)**

![Big League U](web/public/og-image.png)

## What it does

- **Stats:** NFL players by college (kickers, punters and long snappers aren't included yet), filterable by side of ball, position, NFL conference, division, team, season, and active vs all-time.
- **Compare:** up to four schools or conferences head to head (for example Ohio State vs LSU receivers), with sortable player tables and summary cards.
- **Home:** a school search and this season's winner at every position (Who is WRU? QBU? DBU?).
- **Position U:** the top 25 schools or conferences at a position (QBU, RBU, WRU, TEU, DLU, LBU, DBU), ranked by fantasy points with common scoring (PPR, .5 PPR or 0 PPR on offense, IDP on defense), or by any single stat, as a total, top 3, per-player average or number of players.
- **Careers back to 1983:** nflverse stats start in 1999, so earlier regular seasons are added from Wikipedia, but only for players whose numbers pass three accuracy checks.
- **Regular season by default:** career totals match official numbers, with full season and playoffs one click away.
- **Search pages:** plain-HTML pages at /qbu, /rbu, /wru, /teu, /dlu, /lbu and /dbu, rebuilt on every deploy by `scripts/build_seo_pages.py` with the same rankings as Position U, so search engines can read them. The build also writes the sitemap and a text summary into the home page.
- **School pages:** one per school with at least 5 active NFL players or a top 25 rank at any position (/ohio-state), listed at /schools and built by `scripts/build_school_pages.py`.
- **Shareable links:** every filter lives in the URL, so a comparison can be texted as a link.
- **Fresh on game days:** checks for new stats every 30 minutes during NFL game windows and nightly otherwise.

## Architecture

```mermaid
flowchart LR
  subgraph Sources
    NV[nflverse<br/>players, rosters, stats, draft]
    CF[CollegeFootballData API<br/>conferences, colors]
    WP[Wikipedia<br/>pre-1999 seasons, one-time]
  end

  subgraph Once[One-time pre-1999 fill]
    PRE[Fetch, parse and<br/>3 accuracy checks] --> SEED[(Checked dbt seeds<br/>in git)]
    PRE --> ARC[(S3 private archive<br/>raw pages)]
  end

  subgraph AWS
    EB[EventBridge Scheduler<br/>game days + nightly] --> DL[Lambda<br/>dispatcher]
    SSM[(SSM Parameter Store<br/>GitHub token)] -.-> DL
    S3[(S3<br/>private bucket)] --> CDN[CloudFront<br/>+ ACM + Route 53]
    WD[Lambda<br/>watchdog] --> SNS[SNS email alerts]
    BUD[AWS Budgets] --> SNS
  end

  subgraph GHA[GitHub Actions]
    CHK{New nflverse<br/>uploads?}
    ING[Python ingest<br/>nflreadpy, Polars]
    DBT[dbt + DuckDB<br/>build and test]
    WEB[Vite build]
    LC[Update Last checked]
  end

  DL -- workflow_dispatch --> CHK
  CHK -- no --> LC
  CHK -- yes --> ING
  NV --> ING
  CF --> ING
  WP --> PRE
  SEED --> DBT
  ING --> DBT --> WEB
  WEB -- OIDC, no stored keys --> S3
  LC --> S3
  CDN --> U[Browser<br/>React + DuckDB-WASM]
  WD -. checks .-> CDN
```

**How a refresh works**

1. EventBridge Scheduler fires on a fixed schedule (Pacific time) and a small Lambda starts the GitHub Actions workflow.
2. The workflow compares nflverse's file upload times with the ones recorded in the live site's `meta.json`. If nothing changed, it only updates "Last checked."
3. If there is new data, it downloads it, builds the models with dbt (staging, intermediate, marts) and runs the tests. Any failed download or test stops the deploy.
4. The marts are written as Parquet files and deployed with the site to S3 behind CloudFront.
5. In the browser, **DuckDB-WASM** queries those Parquet files directly. There is no backend server or database to run.

**How pre-1999 seasons were added (one time)**

nflverse player stats start in 1999. For the 1,171 skill and defensive players whose careers began earlier, each
player's Wikipedia article was found by his Pro Football Reference ID, its season tables were parsed, and seasons were
kept only if all three checks passed: the article's 1999+ seasons match nflverse, pre-1999 plus 1999+ totals equal
the official career totals exactly, and every season matches an NFL roster spot in nflverse's rosters. 504 players
passed (2,397 regular seasons, 1983 to 1998); the rest are flagged on the site.

nflverse also has no player stats for three 1999-2000 games. Those lines are filled from the same Wikipedia pages,
only for players whose careers then add up to their official totals (47 player-games), which also let 29 more players
pass the pre-1999 check. Details are in [`ingest/missing_games/README.md`](ingest/missing_games/README.md). The results are committed as dbt seeds,
so regular refreshes never touch Wikipedia. Details are in [`ingest/pre1999/README.md`](ingest/pre1999/README.md).

## Stack

| Layer | Tools |
|---|---|
| Ingest | Python, nflreadpy, Polars, CollegeFootballData API; Beautiful Soup and pandas for the one-time Wikipedia fill |
| Transform | dbt-duckdb (staging, intermediate and mart models, seeds, data tests), Parquet |
| Frontend | React, Vite, DuckDB-WASM (SQL in the browser) |
| Hosting | S3, CloudFront (Origin Access Control), ACM, Route 53; private versioned S3 archive for one-time source downloads |
| Infrastructure as code | Terraform with S3 remote state |
| Orchestration | EventBridge Scheduler, Lambda, GitHub Actions |
| Security | GitHub OIDC to an IAM role scoped to one bucket and one distribution; token in SSM SecureString |
| Monitoring | Watchdog Lambda, SNS email alerts, AWS Budgets, GitHub failure emails |
| Usage analytics | Cookie-free first-party pings answered by a CloudFront Function, CloudFront access logs in S3 (30-day expiry), weekly report Lambda emailed through SES |
| Email | ImprovMX forwarding for @bigleagueu.com, SES with DKIM, SPF and DMARC for sending |

## Design notes

- **No backend.** Serving Parquet files to DuckDB-WASM keeps the site static, fast and nearly free, while still allowing real SQL filtering and aggregation.
- **College matching.** nflverse college names are matched to CollegeFootballData programs through cleaning rules, alternate names and an alias seed. A dbt test fails the build if more than 5% of players are unmatched (currently about 1%).
- **Current conference.** Schools are grouped by the conference they play in today, for every season.
- **Correct or blank, never guessed.** Pre-1999 numbers are only used when they reproduce official career totals exactly; one Wikipedia typo (a 2-touchdown error) was enough to exclude a player. Tackles before 1994, when teams didn't record them consistently, are left blank.
- **Games played.** nflverse's weekly stats only list players who recorded a stat, which misses most of an offensive lineman's games. From 2013 on, games also come from nflverse's snap counts, and a dbt test fails the build if linemen's games drop. Before 2013 linemen's games are left blank.
- **Today's franchises.** Older seasons are listed under the current franchise (Oilers as TEN, Raiders as LV) so team filters work across eras, and a traded player's season is credited to his last team, the same rule nflverse seasons use.
- **Accurate "Data as of."** nflverse's own `timestamp.json` is written at the end of its job and can lag the data, so the pipeline reads each file's upload time from the GitHub Releases API instead.
- **Reliable scheduling.** GitHub's built-in cron is best-effort and skipped runs in testing, so AWS EventBridge is the clock and GitHub does the work.
- **OIDC without long-lived keys.** The IAM trust policy pins GitHub's immutable owner and repository IDs, the format GitHub adopted for new and renamed repos in 2026.
- **Analytics without trackers.** The site sends tiny cookie-free requests to its own domain, which a CloudFront Function answers at the edge with an empty 204. CloudFront's access logs are the only storage, and a Monday Lambda turns them into totals. Page loads in the same logs give a count that content blockers can't hide.
- **Caching.** Hashed assets are cached for a year; data files use a short CDN cache and are always revalidated by browsers.

## Cost

About **$2 per month**, mostly the domain ($16 a year) and the Route 53 hosted zone ($0.50 a month). Lambda, EventBridge Scheduler, SNS, SSM, S3 (including the ~100 MB archive) and CloudFront stay within free tiers or cost cents at this traffic, and GitHub Actions is free for public repos.

## Repo layout

```
ingest/       Python downloads (nflverse, CollegeFootballData), the freshness check, and the one-time pre1999/ fill
transform/    dbt project: models, seeds, tests
web/          React + Vite site
infra/        Terraform: site hosting, DNS, OIDC role, scheduler, monitoring, archive bucket
scripts/      Deploy and "last checked" helpers
.github/      GitHub Actions workflow
```

## Run it locally

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # add a free CollegeFootballData API key
python ingest/pull_nflverse.py
python ingest/pull_cfbd.py
cd transform && dbt build && cd ..
cd web && npm install && npm run dev
```

## Data sources and credits

- **NFL stats, rosters, draft picks and Pro Bowls:** [nflverse](https://github.com/nflverse), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Draft, Pro Bowl and snap count data is originally compiled by [Pro Football Reference](https://www.pro-football-reference.com) and redistributed by nflverse.
- **School conferences and colors:** data provided by [CollegeFootballData.com](https://collegefootballdata.com), under its [terms of use](https://collegefootballdata.com/terms).
- **Pre-1999 seasons:** adapted from [English Wikipedia](https://en.wikipedia.org) player articles by Wikipedia's editors, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The adapted files (`transform/seeds/pre1999_*.csv` and `ingest/pre1999/`) are shared under the same license, and every row links to the article revision used.
- **Player matching:** [Wikidata](https://www.wikidata.org) (CC0).

Site numbers are our own calculations from these sources, which don't endorse this project. See [NOTICE.md](NOTICE.md) for licenses, the changes we make, software credits and what we don't use. Not affiliated with or endorsed by the NFL, its teams, the NCAA, any conference or any college.

## License

© 2026 Big League U (jlg-97). All rights reserved. The code is public to read, but it is not licensed for reuse. Data files
keep the licenses of their sources listed in [NOTICE.md](NOTICE.md), so the pre-1999 files stay under CC BY-SA 4.0.
