# Big League U

**Which college really produces NFL talent?** Big League U tracks the NFL stats of every college football program's alumni, so you can settle debates like "Wide Receiver U" with data.

**Live site: [bigleagueu.com](https://bigleagueu.com)**

![Big League U](web/public/og-image.png)

## What it does

- **Stats:** every NFL player by college, filterable by side of ball, position, NFL conference, division, team, season, and active vs all-time.
- **Compare:** up to four schools or conferences head to head (for example Ohio State vs LSU receivers), with sortable player tables and summary cards.
- **Shareable links:** every filter lives in the URL, so a comparison can be texted as a link.
- **Fresh on game days:** checks for new stats every 30 minutes during NFL game windows and nightly otherwise.

## Architecture

```mermaid
flowchart LR
  subgraph Sources
    NV[nflverse<br/>players, rosters, stats, draft]
    CF[CollegeFootballData API<br/>conferences, colors]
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

## Stack

| Layer | Tools |
|---|---|
| Ingest | Python, nflreadpy, Polars, CollegeFootballData API |
| Transform | dbt-duckdb (staging, intermediate and mart models, seeds, data tests), Parquet |
| Frontend | React, Vite, DuckDB-WASM (SQL in the browser) |
| Hosting | S3, CloudFront (Origin Access Control), ACM, Route 53 |
| Infrastructure as code | Terraform with S3 remote state |
| Orchestration | EventBridge Scheduler, Lambda, GitHub Actions |
| Security | GitHub OIDC to an IAM role scoped to one bucket and one distribution; token in SSM SecureString |
| Monitoring | Watchdog Lambda, SNS email alerts, AWS Budgets, GitHub failure emails |

## Design notes

- **No backend.** Serving Parquet files to DuckDB-WASM keeps the site static, fast and nearly free, while still allowing real SQL filtering and aggregation.
- **College matching.** nflverse college names are matched to CollegeFootballData programs through cleaning rules, alternate names and an alias seed. A dbt test fails the build if more than 5% of players are unmatched (currently about 1%).
- **Current conference.** Schools are grouped by the conference they play in today, for every season.
- **Accurate "Data as of."** nflverse's own `timestamp.json` is written at the end of its job and can lag the data, so the pipeline reads each file's upload time from the GitHub Releases API instead.
- **Reliable scheduling.** GitHub's built-in cron is best-effort and skipped runs in testing, so AWS EventBridge is the clock and GitHub does the work.
- **OIDC without long-lived keys.** The IAM trust policy pins GitHub's immutable owner and repository IDs, the format GitHub adopted for new and renamed repos in 2026.
- **Caching.** Hashed assets are cached for a year; data files use a short CDN cache and are always revalidated by browsers.

## Cost

About **$2 per month**, mostly the domain ($16 a year) and the Route 53 hosted zone ($0.50 a month). Lambda, EventBridge Scheduler, SNS, SSM, S3 and CloudFront stay within free tiers at this traffic, and GitHub Actions is free for public repos.

## Repo layout

```
ingest/       Python downloads (nflverse, CollegeFootballData) and the freshness check
transform/    dbt project: models, seeds, tests
web/          React + Vite site
infra/        Terraform: site hosting, DNS, OIDC role, scheduler, monitoring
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

## Data and credits

NFL data from [nflverse](https://github.com/nflverse). Conferences and colors from [CollegeFootballData](https://collegefootballdata.com). Not affiliated with or endorsed by the NFL, its teams, the NCAA or any college.
