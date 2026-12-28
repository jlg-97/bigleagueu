"""Watchdog: email an alert if the site is down or the data pipeline has stopped checking.

Runs on a schedule. Reads the live meta.json and alerts when "last_checked" is too old.
"""
import json
import os
import urllib.request
from datetime import datetime, timezone

import boto3

SITE_URL = os.environ["SITE_URL"]
TOPIC_ARN = os.environ["TOPIC_ARN"]
MAX_AGE_HOURS = float(os.environ.get("MAX_AGE_HOURS", "26"))

sns = boto3.client("sns")


def alert(subject, body):
    sns.publish(TopicArn=TOPIC_ARN, Subject=subject[:100], Message=body)
    print("ALERT:", subject)


def handler(event, context):
    url = f"{SITE_URL}/data/meta.json"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "bigleagueu-watchdog", "Cache-Control": "no-cache"})
        with urllib.request.urlopen(req, timeout=20) as r:
            meta = json.load(r)
    except Exception as e:  # site down, DNS, bad JSON...
        alert("Big League U: site unreachable", f"Could not load {url}\n\n{e!r}")
        return {"ok": False}

    checked = meta.get("last_checked")
    if not checked:
        alert("Big League U: meta.json has no last_checked", json.dumps(meta, indent=2))
        return {"ok": False}

    age_h = (datetime.now(timezone.utc) - datetime.fromisoformat(checked.replace("Z", "+00:00"))).total_seconds() / 3600
    print(f"last_checked {checked} ({age_h:.1f} h ago), data_as_of {meta.get('data_as_of')}")
    if age_h > MAX_AGE_HOURS:
        alert(
            "Big League U: data pipeline stopped",
            f"The site was last checked for new data {age_h:.0f} hours ago ({checked}).\n"
            "The GitHub Actions schedule may be paused or failing.\n\n"
            "Check: https://github.com/jlg-97/bigleagueu/actions",
        )
        return {"ok": False}
    return {"ok": True, "age_hours": round(age_h, 1)}
