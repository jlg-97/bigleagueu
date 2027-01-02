"""Monday report: last week's visits and usage, from CloudFront's access logs, emailed through SES.

Two sources in the same logs:
  * Page loads: every GET of the site's page or a search page (/wru, /ohio-state). Content blockers can't stop these, so they are the floor.
  * Pings to /api/p (see web/src/lib/ping.js): tabs viewed, features used, seconds on each tab. No cookies or IDs.
Visitors per day: an IP address and browser are hashed with a random salt made fresh for each run and never stored,
so the codes can't be reversed or matched across reports.

Run by hand for any week:  {"week_start": "2026-12-21"}  (a Monday, Pacific time)
"""
import gzip
import hashlib
import html
import os
import re
import secrets
import statistics
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta, timezone
from urllib.parse import parse_qs, unquote, urlparse
from zoneinfo import ZoneInfo

import boto3

PT = ZoneInfo("America/Los_Angeles")
BOTS = re.compile(r"bot|crawl|spider|slurp|preview|facebookexternalhit|curl|wget|python|headless|monitor|scan|okhttp|go-http",
                  re.I)
PAGES = ["home", "stats", "compare", "u", "about", "terms", "privacy"]
PAGE_NAMES = {"home": "Home", "stats": "Stats", "compare": "Compare", "u": "Position U", "leaders": "Leaderboard (old)",
              "qbu": "QBU page", "rbu": "RBU page", "wru": "WRU page", "teu": "TEU page",
              "dlu": "DLU page", "lbu": "LBU page", "dbu": "DBU page",
              "schools": "All schools page", "about": "About / FAQ",
              "terms": "Terms", "privacy": "Privacy"}

# Every address that is a page: the site itself, or one word (/wru, /ohio-state). Files have a dot, folders a second
# slash, and an address that doesn't exist is logged as a 404, so none of those count.
PAGE_STEM = re.compile(r"^/(index\.html|[a-z0-9-]+/?)?$", re.I)

s3 = boto3.client("s3")


def unq(v):
    """CloudFront logs URL-encode values that may already be encoded: decode until it stops changing."""
    for _ in range(3):
        nv = unquote(v)
        if nv == v:
            break
        v = nv
    return v


def read_logs(bucket, prefix, dist, start_utc, end_utc):
    """Yield one dict per log line between start and end (UTC)."""
    day = start_utc.date()
    while day <= end_utc.date():
        pages = s3.get_paginator("list_objects_v2").paginate(Bucket=bucket, Prefix=f"{prefix}{dist}.{day:%Y-%m-%d}-")
        for page in pages:
            for obj in page.get("Contents", []):
                body = s3.get_object(Bucket=bucket, Key=obj["Key"])["Body"].read()
                fields = None
                for line in gzip.decompress(body).decode("utf-8", "replace").splitlines():
                    if line.startswith("#Fields:"):
                        fields = line.split()[1:]
                        continue
                    if line.startswith("#") or not fields:
                        continue
                    row = dict(zip(fields, line.split("\t")))
                    ts = datetime.fromisoformat(f"{row['date']}T{row['time']}").replace(tzinfo=timezone.utc)
                    if start_utc <= ts < end_utc:
                        row["ts"] = ts
                        yield row
        day += timedelta(days=1)


def summarize(rows, own_host, salt):
    out = {
        "loads": 0, "loads_by_day": Counter(), "visitors_by_day": defaultdict(set), "visitors": set(),
        "referrers": Counter(), "devices": Counter(), "landings": Counter(),
        "views": Counter(), "times": defaultdict(list), "clicks": Counter(), "pings": 0,
    }
    for r in rows:
        ua = unq(r.get("cs(User-Agent)", "-"))
        if BOTS.search(ua):
            continue
        stem, status, method = r.get("cs-uri-stem", ""), r.get("sc-status", ""), r.get("cs-method", "")
        day = r["ts"].astimezone(PT).date()
        if stem == "/api/p":
            q = {k: unq(v[0]) for k, v in parse_qs(r.get("cs-uri-query", "") if r.get("cs-uri-query") != "-" else "").items()}
            out["pings"] += 1
            t, p = q.get("t"), q.get("p", "?")
            if t == "view":
                out["views"][p] += 1
            elif t == "time":
                try:
                    out["times"][p].append(int(q.get("s", "0")))
                except ValueError:
                    pass
            elif t == "click" and q.get("k"):
                out["clicks"][q["k"]] += 1
            continue
        if method == "GET" and PAGE_STEM.match(stem) and status in ("200", "304"):
            out["loads"] += 1
            out["loads_by_day"][day] += 1
            who = hashlib.sha256(f"{salt}|{r.get('c-ip')}|{ua}".encode()).hexdigest()
            out["visitors_by_day"][day].add(who)
            out["visitors"].add(who)
            ref = unq(r.get("cs(Referer)", "-"))
            host = urlparse(ref).hostname if ref not in ("-", "") else None
            host = (host or "").removeprefix("www.")
            if host != own_host:  # arrived from outside, not from another page here
                out["referrers"][host or "(direct or app)"] += 1
                out["landings"]["Home page or app" if stem in ("/", "/index.html") else stem.lower().rstrip("/")] += 1
            out["devices"]["Phone or tablet" if re.search(r"Mobi|Android|iPhone|iPad", ua) else "Computer"] += 1
    return out


def pct(new, old):
    if not old:
        return ""
    change = (new - old) / old * 100
    return f" ({'+' if change >= 0 else ''}{change:.0f}% vs prior week)"


def fmt_secs(s):
    s = int(round(s))
    return f"{s // 60}m {s % 60:02d}s" if s >= 60 else f"{s}s"


def build_email(week_start, cur, prev, site):
    week_end = week_start + timedelta(days=6)
    span = f"{week_start:%b %-d} to {week_end:%b %-d}"
    visitors = len(cur["visitors"])
    subject = f"Big League U weekly: {visitors:,} visitors, {cur['loads']:,} visits ({span})"

    def table(title, header, rows, note=None):
        body = "".join(
            "<tr>" + "".join(f"<td style='padding:4px 12px 4px 0;{'text-align:right;' if i else ''}'>{html.escape(str(c))}</td>"
                             for i, c in enumerate(row)) + "</tr>" for row in rows) or \
            f"<tr><td style='color:#666'>Nothing yet</td></tr>"
        head = "".join(f"<th style='text-align:{'right' if i else 'left'};padding:4px 12px 4px 0;color:#555;font-weight:600'>"
                       f"{html.escape(h)}</th>" for i, h in enumerate(header))
        n = f"<p style='color:#666;font-size:12px;margin:4px 0 0'>{html.escape(note)}</p>" if note else ""
        return (f"<h3 style='margin:22px 0 6px;color:#1D3557'>{html.escape(title)}</h3>"
                f"<table style='border-collapse:collapse;font-size:14px'><tr>{head}</tr>{body}</table>{n}")

    days = [week_start + timedelta(days=i) for i in range(7)]
    by_day = [(f"{d:%a %b %-d}", f"{len(cur['visitors_by_day'][d]):,}", f"{cur['loads_by_day'][d]:,}") for d in days]
    tabs, schools = [], [(f"/{p}", f"{v:,}") for p, v in cur["views"].most_common() if p not in PAGE_NAMES][:15]
    for p in sorted(set(cur["views"]) | set(cur["times"]), key=lambda p: -cur["views"][p]):
        if p not in PAGE_NAMES:  # school pages get their own table
            continue
        t = cur["times"].get(p, [])
        tabs.append((PAGE_NAMES.get(p, p), f"{cur['views'][p]:,}",
                     fmt_secs(statistics.median(t)) if t else "-", fmt_secs(statistics.mean(t)) if t else "-"))
    clicks = [(k, f"{v:,}") for k, v in cur["clicks"].most_common(20)]
    refs = [(k, f"{v:,}") for k, v in cur["referrers"].most_common(10)]
    lands = [(k, f"{v:,}") for k, v in cur["landings"].most_common(25)]
    devices = [(k, f"{v:,}") for k, v in cur["devices"].most_common()]

    summary = (
        f"<p style='font-size:15px;margin:0 0 4px'><b>{visitors:,}</b> visitors{pct(visitors, len(prev['visitors']))}</p>"
        f"<p style='font-size:15px;margin:0 0 4px'><b>{cur['loads']:,}</b> visits{pct(cur['loads'], prev['loads'])}</p>"
        f"<p style='font-size:15px;margin:0'><b>{sum(cur['views'].values()):,}</b> tab views and "
        f"<b>{sum(cur['clicks'].values()):,}</b> feature uses counted</p>")
    html_body = (
        "<div style='font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1D3557;max-width:640px'>"
        f"<h2 style='margin:0 0 4px'>Big League U, week of {span}</h2>"
        f"<p style='color:#666;margin:0 0 16px'>Monday to Sunday, Pacific time. <a href='https://{site}'>{site}</a></p>"
        + summary
        + table("By day", ["Day", "Visitors", "Visits"], by_day)
        + table("Tabs", ["Tab", "Views", "Median time", "Average time"], tabs,
                "Time counts only while the tab is on screen; visits under 2 seconds are skipped.")
        + table("Top school pages", ["Page", "Views"], schools)
        + table("What people used", ["Feature", "Uses"], clicks,
                "filter:x = a filter changed (once per tab view), sort:x = a column sorted, out:x = a link to another "
                "site, teams = a Teams breakdown opened, leader_row = a Position U row opened in Compare, u_card:X = a home page card opened.")
        + table("Where visitors came from", ["Site", "Visits"], refs)
        + table("Where they landed", ["Page", "Visits"], lands)
        + table("Devices", ["Device", "Visits"], devices,
                "Countries and U.S. states: CloudFront console, Reports and analytics, Viewers.")
        + "<p style='color:#666;font-size:12px;margin-top:24px'>Visits are page loads, which content blockers can't "
          "hide. Tab views, times and feature uses come from the site's cookie-free pings, which a few strict "
          "blockers may stop, so they can run a little low.</p></div>")
    text = [subject, "", f"Visitors: {visitors:,}{pct(visitors, len(prev['visitors']))}",
            f"Visits: {cur['loads']:,}{pct(cur['loads'], prev['loads'])}", "", "Tabs:"]
    text += [f"  {a}: {b} views, median {c}" for a, b, c, _ in tabs] or ["  none"]
    text += ["", "Top features:"] + ([f"  {a}: {b}" for a, b in clicks[:10]] or ["  none"])
    text += ["", "Top referrers:"] + ([f"  {a}: {b}" for a, b in refs] or ["  none"])
    return subject, html_body, "\n".join(text)


def handler(event, context):
    env = os.environ
    if event and event.get("week_start"):
        week_start = date.fromisoformat(event["week_start"])
    else:
        today = datetime.now(PT).date()
        week_start = today - timedelta(days=today.weekday() + 7)  # last week's Monday
    start = datetime.combine(week_start, time(0), PT)
    end = start + timedelta(days=7)
    salt = secrets.token_hex(16)

    def week(s, e):
        rows = read_logs(env["LOG_BUCKET"], env["LOG_PREFIX"], env["DISTRIBUTION_ID"],
                         s.astimezone(timezone.utc), e.astimezone(timezone.utc))
        return summarize(rows, env["SITE_HOST"], salt)

    cur = week(start, end)
    prev = week(start - timedelta(days=7), start)
    subject, html_body, text = build_email(week_start, cur, prev, env["SITE_HOST"])
    if event and event.get("dry_run"):
        return {"subject": subject, "text": text}
    boto3.client("sesv2").send_email(
        FromEmailAddress=env["REPORT_FROM"],
        Destination={"ToAddresses": [env["REPORT_TO"]]},
        Content={"Simple": {"Subject": {"Data": subject},
                            "Body": {"Html": {"Data": html_body}, "Text": {"Data": text}}}},
    )
    return {"subject": subject, "visits": cur["loads"], "pings": cur["pings"]}
