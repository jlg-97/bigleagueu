"""When did nflverse last publish each dataset we use?

nflverse posts a small timestamp.json next to every data release, so we can
check for new data in a second instead of downloading everything.
"""
import json
import urllib.request
from datetime import datetime, timedelta, timezone

BASE = "https://github.com/nflverse/nflverse-data/releases/download"

# our dataset name -> nflverse release tag
TAGS = {
    "players": "players",
    "rosters": "rosters",
    "player_stats": "stats_player",
    "draft_picks": "draft_picks",
}

# nflverse writes times like "2026-12-27 20:03:14 EST"
OFFSETS = {"UTC": 0, "GMT": 0, "EST": -5, "EDT": -4, "CST": -6, "CDT": -5, "CET": 1, "CEST": 2}


def to_utc_iso(text):
    stamp, _, zone = text.strip().rpartition(" ")
    if zone not in OFFSETS:  # no zone given: treat as UTC
        stamp, zone = text.strip(), "UTC"
    local = datetime.strptime(stamp, "%Y-%m-%d %H:%M:%S")
    utc = local - timedelta(hours=OFFSETS[zone])
    return utc.replace(tzinfo=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def fetch_times():
    """Return {dataset: last update time in UTC ISO format}."""
    times = {}
    for name, tag in TAGS.items():
        with urllib.request.urlopen(f"{BASE}/{tag}/timestamp.json", timeout=30) as r:
            times[name] = to_utc_iso(json.load(r)["last_updated"])
    return times


if __name__ == "__main__":
    print(json.dumps(fetch_times(), indent=2))
