#!/usr/bin/env python3
"""
Altiora Estudio: apply the data-retention policy to leads that ALREADY exist.

New leads get a `ttl` from the Lambdas (see RETENTION_DAYS). Older leads have
none, so they would be kept forever. This script brings them in line:

  * lead older than the retention period  -> DELETED now
  * lead within the retention period      -> gets a `ttl` (DynamoDB deletes it later)
  * lead that already has a `ttl`         -> left alone
  * rate-limit helper rows (kind=ratelimit) -> left alone (they expire by themselves)

SAFE BY DEFAULT: with no flags it only PRINTS what it would do (dry run).
Nothing is changed until you pass --apply.

Usage (needs the AWS CLI configured for the right account):
  python3 aws/retention-cleanup.py                 # dry run
  python3 aws/retention-cleanup.py --apply         # do it
  python3 aws/retention-cleanup.py --keep id1,id2  # never delete these ids (e.g. customers)

Personal data (emails, names) is never printed; only counts and item ids.
"""
import argparse
import json
import subprocess
import sys
import time
from datetime import datetime, timezone

REGION = "us-east-1"
TABLE = "EstudioNubeLeads"
ACCOUNT_ID = "229975483756"
RETENTION_DAYS = 730  # keep in sync with RETENTION_DAYS in the Lambdas + privacy notice


def parse_created(value):
    """ISO-8601 string -> epoch seconds, or None if unusable."""
    try:
        return int(datetime.fromisoformat(str(value).replace("Z", "+00:00")).timestamp())
    except (ValueError, TypeError):
        return None


def plan(items, now, keep=frozenset(), retention_days=RETENTION_DAYS):
    """Decide what to do with each item. Pure function (unit-testable)."""
    out = {"delete": [], "backfill": [], "has_ttl": [], "skip": [], "unreadable": []}
    span = retention_days * 86400
    for it in items:
        item_id = it.get("id", {}).get("S")
        if not item_id:
            out["unreadable"].append(None)
            continue
        if it.get("kind", {}).get("S") == "ratelimit":
            out["skip"].append(item_id)
            continue
        if "ttl" in it:
            out["has_ttl"].append(item_id)
            continue
        created = parse_created(it.get("createdAt", {}).get("S"))
        if created is None:
            out["unreadable"].append(item_id)  # never guess: report, do not delete
            continue
        expires = created + span
        if item_id in keep:
            out["skip"].append(item_id)
        elif expires <= now:
            out["delete"].append(item_id)
        else:
            out["backfill"].append((item_id, expires))
    return out


def aws(*args):
    res = subprocess.run(["aws", "--region", REGION, "--output", "json", *args],
                         capture_output=True, text=True)
    if res.returncode != 0:
        sys.exit("AWS CLI error: " + res.stderr.strip()[:400])
    return json.loads(res.stdout) if res.stdout.strip() else {}


def scan_all():
    items, token = [], None
    while True:
        args = ["dynamodb", "scan", "--table-name", TABLE,
                "--projection-expression", "id, createdAt, #t, kind",
                "--expression-attribute-names", '{"#t":"ttl"}']
        if token:
            args += ["--starting-token", token]
        page = aws(*args)
        items += page.get("Items", [])
        token = page.get("NextToken")
        if not token:
            return items


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true", help="actually change data")
    ap.add_argument("--keep", default="", help="comma-separated ids that must never be deleted")
    args = ap.parse_args()
    keep = frozenset(x.strip() for x in args.keep.split(",") if x.strip())

    who = aws("sts", "get-caller-identity")
    if who.get("Account") != ACCOUNT_ID:
        sys.exit(f"Wrong AWS account ({who.get('Account')}). Expected {ACCOUNT_ID}. Stopping.")

    now = int(time.time())
    p = plan(scan_all(), now, keep)
    print(f"Retention: {RETENTION_DAYS} days  |  mode: {'APPLY' if args.apply else 'DRY RUN'}")
    print(f"  to DELETE now (older than retention): {len(p['delete'])}")
    print(f"  to get a ttl (still within retention): {len(p['backfill'])}")
    print(f"  already have a ttl:                    {len(p['has_ttl'])}")
    print(f"  skipped (helper rows / --keep):        {len(p['skip'])}")
    print(f"  unreadable (left untouched):           {len(p['unreadable'])}")
    if not args.apply:
        print("\nDry run only. Nothing was changed. Re-run with --apply to proceed.")
        return

    for item_id in p["delete"]:
        aws("dynamodb", "delete-item", "--table-name", TABLE,
            "--key", json.dumps({"id": {"S": item_id}}))
    for item_id, expires in p["backfill"]:
        aws("dynamodb", "update-item", "--table-name", TABLE,
            "--key", json.dumps({"id": {"S": item_id}}),
            "--update-expression", "SET #t = :t",
            "--condition-expression", "attribute_not_exists(#t)",
            "--expression-attribute-names", '{"#t":"ttl"}',
            "--expression-attribute-values", json.dumps({":t": {"N": str(expires)}}))
    print(f"\nDone. Deleted {len(p['delete'])}, set ttl on {len(p['backfill'])}.")


if __name__ == "__main__":
    main()
