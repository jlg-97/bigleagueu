"""Download NFL data from nflverse into data/raw/nflverse/.

Run from the repo root:  python ingest/pull_nflverse.py
"""
import json
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import nflreadpy as nfl

from nflverse_times import fetch_times

OUT = Path("data/raw/nflverse")
OUT.mkdir(parents=True, exist_ok=True)

SNAPS_URL = "https://github.com/nflverse/nflverse-data/releases/download/snap_counts/snap_counts_{}.parquet"


def load_snap_counts():
    """Snap counts for every season. Each fall, stats are posted a little before the new season's first snap count
    file exists. That one gap is skipped so it can't hold up the refresh; any other failure still stops the build."""
    season = nfl.get_current_season()
    try:
        urllib.request.urlopen(urllib.request.Request(SNAPS_URL.format(season), method="HEAD"), timeout=30).close()
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise
        print(f"  no {season} snap counts yet, using seasons through {season - 1}")
        season -= 1
    return nfl.load_snap_counts(seasons=list(range(2013, season + 1)))


# name -> function that returns a Polars DataFrame
DATASETS = {
    "players": lambda: nfl.load_players(),                      # one row per player, includes college
    "rosters": lambda: nfl.load_rosters(seasons=True),          # team and position by season
    "player_stats": lambda: nfl.load_player_stats(seasons=True),  # weekly offense, defense, kicking
    "draft_picks": lambda: nfl.load_draft_picks(seasons=True),  # draft info, Pro Bowls, All-Pros
    "snap_counts": load_snap_counts,                            # who was on the field, 2013 on (games played)
}


def main():
    # Record nflverse's publish times first, so an update mid-download gets picked up next run.
    sources = fetch_times()
    manifest = {
        "pulled_at": datetime.now(timezone.utc).isoformat(),
        "stats_updated_at": sources["player_stats"],  # shown on the site as "Data as of"
        "sources": sources,
        "files": {},
    }
    for name, load in DATASETS.items():
        print(f"Downloading {name}...", flush=True)
        try:
            df = load()
            path = OUT / f"{name}.parquet"
            df.write_parquet(path)
            manifest["files"][name] = {"rows": df.height, "columns": df.width}
            print(f"  saved {df.height:,} rows to {path}")
        except Exception as e:  # keep going so one bad file doesn't stop the rest
            manifest["files"][name] = {"error": str(e)}
            print(f"  FAILED: {e}")
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print("Done. Summary in", OUT / "manifest.json")
    if any("error" in f for f in manifest["files"].values()):
        sys.exit("One or more downloads failed.")  # stops the automated build before it publishes


if __name__ == "__main__":
    main()
