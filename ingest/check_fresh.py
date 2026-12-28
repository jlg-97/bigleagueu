"""Decide whether the site needs a rebuild.

Compares nflverse's latest publish times with the ones saved in the live
site's meta.json. Usage:  python ingest/check_fresh.py path/to/live_meta.json
Writes changed=true/false for GitHub Actions.
"""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from nflverse_times import fetch_times  # noqa: E402


def main():
    live_path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("data/live_meta.json")
    try:
        live = json.loads(live_path.read_text()).get("sources") or {}
    except (FileNotFoundError, json.JSONDecodeError):
        live = {}

    latest = fetch_times()
    new = [name for name, t in latest.items() if live.get(name) != t]
    force = os.getenv("FORCE", "false").lower() == "true"
    changed = force or bool(new)

    if force:
        print("Forced rebuild.")
    elif new:
        for name in new:
            print(f"New {name}: {live.get(name)} -> {latest[name]}")
    else:
        print("No new nflverse data. Skipping rebuild.")

    out = os.getenv("GITHUB_OUTPUT")
    if out:
        with open(out, "a") as f:
            f.write(f"changed={'true' if changed else 'false'}\n")


if __name__ == "__main__":
    main()
