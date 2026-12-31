"""When did nflverse last upload each dataset we use?

Uses GitHub's record of when each release file was uploaded, which is exact.
(nflverse's own timestamp.json is written at the end of its job and can lag the files.)
Set GH_TOKEN or GITHUB_TOKEN for a higher API rate limit; it works without one too.
"""
import json
import os
import urllib.request

API = "https://api.github.com/repos/nflverse/nflverse-data/releases/tags"

# our dataset -> (nflverse release tag, file name prefix we download)
SOURCES = {
    "players": ("players", "players.parquet"),
    "rosters": ("rosters", "roster_"),
    "player_stats": ("stats_player", "stats_player_week_"),
    "draft_picks": ("draft_picks", "draft_picks.parquet"),
    "snap_counts": ("snap_counts", "snap_counts_"),
}


def _get(url):
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "bigleagueu"}
    token = os.getenv("GH_TOKEN") or os.getenv("GITHUB_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=30) as r:
        return json.load(r)


def fetch_times():
    """Return {dataset: newest upload time (UTC ISO) of the parquet files we use}."""
    times = {}
    for name, (tag, prefix) in SOURCES.items():
        assets = _get(f"{API}/{tag}")["assets"]
        stamps = [a["updated_at"] for a in assets if a["name"].startswith(prefix) and a["name"].endswith(".parquet")]
        if not stamps:
            raise RuntimeError(f"No {prefix}*.parquet files found in nflverse release '{tag}'")
        times[name] = max(stamps)
    return times


if __name__ == "__main__":
    print(json.dumps(fetch_times(), indent=2))
