#!/usr/bin/env bash
# Re-runs a failed deploy once on a fresh runner when its runner got no answer from the server (#1825).
#
# Some GitHub runners get no answer from the server at all, on every port, while others connect in the
# same minute; a new runner usually gets another address and gets through. Each deploy job already
# waits for the server (wait-for-server.sh); when that gives up it leaves an error annotation titled
# "SSH" that says the server gave the runner "no answer on its SSH port". This script, run by
# deploy-retry.yml when a CI or Deploy to VPS run on main fails, asks GitHub to re-run the run's
# failed jobs only when every failed job carries that annotation, so a real failure is never re-run.
# GitHub's own re-run keeps the run's commit, event and build, and the run turns green when the
# re-run deploys. It re-runs once: MAX_ATTEMPT (default 2) is the last attempt it starts.
#
# A run whose commit is no longer main's head isn't re-run: the newer commit's deploy brings its
# changes (plan-deploy.sh compares with the live commit), and a late re-run could take the place of
# that deploy while it waits for its turn.
#
# Environment: GH_TOKEN (actions: write, checks: read), REPO, RUN_ID, ATTEMPT (the failed attempt),
# HEAD_SHA (the run's commit).
set -euo pipefail

: "${GH_TOKEN:?}" "${REPO:?}" "${RUN_ID:?}" "${ATTEMPT:?}" "${HEAD_SHA:?}"
MAX_ATTEMPT="${MAX_ATTEMPT:-2}"
MARK='no answer on its SSH port'
note() { echo "::notice title=Deploy retry::$*"; }

[[ "$RUN_ID" =~ ^[0-9]+$ && "$ATTEMPT" =~ ^[0-9]+$ && "$MAX_ATTEMPT" =~ ^[0-9]+$ ]] ||
  { echo "::error title=Deploy retry::unexpected run id or attempt"; exit 1; }
if ((ATTEMPT >= MAX_ATTEMPT)); then
  note "attempt $ATTEMPT was already a re-run, so nothing more is started; main deploys with the next merge, or start Deploy to VPS by hand"
  exit 0
fi

main=$(gh api "repos/$REPO/commits/main" --jq .sha)
if [ "$main" != "$HEAD_SHA" ]; then
  note "a newer commit is on main, and its own deploy brings this run's changes, so nothing is re-run"
  exit 0
fi

failed=$(gh api "repos/$REPO/actions/runs/$RUN_ID/attempts/$ATTEMPT/jobs?per_page=100" \
  --jq '.jobs[] | select(.conclusion == "failure") | (.check_run_url | split("/") | last)')
if [ -z "$failed" ]; then
  note "no failed job in attempt $ATTEMPT, so nothing is re-run"
  exit 0
fi

for check in $failed; do
  [[ "$check" =~ ^[0-9]+$ ]] || { echo "::error title=Deploy retry::unexpected check run id"; exit 1; }
  marked=$(gh api "repos/$REPO/check-runs/$check/annotations?per_page=100" \
    --jq "[.[] | select(.title == \"SSH\" and (.message | contains(\"$MARK\")))] | length")
  if [ "$marked" = 0 ]; then
    note "a job failed for another reason than an unreachable server, so nothing is re-run"
    exit 0
  fi
done

gh api -X POST "repos/$REPO/actions/runs/$RUN_ID/rerun-failed-jobs" >/dev/null
echo "::warning title=Deploy retry::the runner got no answer from the server, so the failed jobs run again on a fresh runner: https://github.com/$REPO/actions/runs/$RUN_ID"
