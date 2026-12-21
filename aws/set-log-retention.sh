#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Altiora Estudio — keep Lambda logs for 30 days, then let CloudWatch delete them.
#
# Why: the chat Lambda logs every visitor message (see "input:" in
# aws/lambda/index.mjs). The privacy notice promises these are kept 30 days.
# By default CloudWatch keeps logs FOREVER.
#
# CAUTION: logs older than 30 days are deleted permanently once this runs.
# Run:  bash aws/set-log-retention.sh
# ---------------------------------------------------------------------------
set -euo pipefail
REGION="us-east-1"
DAYS=30
for FN in EstudioNubeLeadFulfillment AltioraContactForm AltioraPlayground; do
  aws logs put-retention-policy --region "$REGION" \
    --log-group-name "/aws/lambda/$FN" --retention-in-days "$DAYS" \
    && echo "   $FN: $DAYS days" || echo "   $FN: log group not found (skipped)"
done
