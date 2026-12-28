"""Start the GitHub Actions refresh on AWS's schedule (GitHub's own cron is unreliable).

Reads a GitHub token from SSM Parameter Store and calls the workflow_dispatch API.
Emails an alert if GitHub refuses (for example, an expired token).
"""
import json
import os
import urllib.error
import urllib.request

import boto3

REPO = os.environ["GITHUB_REPO"]          # owner/name
WORKFLOW = os.environ["WORKFLOW_FILE"]     # refresh.yml
PARAM = os.environ["TOKEN_PARAM"]
TOPIC_ARN = os.environ["TOPIC_ARN"]

ssm = boto3.client("ssm")
sns = boto3.client("sns")


def handler(event, context):
    token = ssm.get_parameter(Name=PARAM, WithDecryption=True)["Parameter"]["Value"]
    req = urllib.request.Request(
        f"https://api.github.com/repos/{REPO}/actions/workflows/{WORKFLOW}/dispatches",
        data=json.dumps({"ref": "main"}).encode(),
        method="POST",
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "bigleagueu-dispatcher",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            print("Dispatched refresh, HTTP", r.status)
            return {"ok": True}
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="replace")[:500]
        sns.publish(
            TopicArn=TOPIC_ARN,
            Subject="Big League U: could not start the data refresh",
            Message=f"GitHub returned HTTP {e.code} when starting {WORKFLOW}.\n\n{body}\n\n"
                    "If this is 401, the GitHub token in SSM has expired. Make a new one and run:\n"
                    "read -s T && aws ssm put-parameter --name " + PARAM + " --type SecureString --overwrite --value \"$T\"",
        )
        raise
