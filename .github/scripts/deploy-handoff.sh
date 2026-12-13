#!/usr/bin/env bash
# Hands a deploy whose runner can't reach the server to a fresh runner (#1825): starts one new
# `Deploy to VPS` run on main, numbered one higher, up to MAX_ATTEMPT runs in all. The retries in
# wait-for-server.sh keep the same runner, and so the same address; a new run gets a new runner,
# which is what got through each time a deploy was re-run by hand.
#
# The new run deploys main's head with a push's rules (deploy.yml passes `push` to plan-deploy.sh for
# a hand-off), so it deploys what changed since the live commit and does nothing if a newer deploy
# already got through. Starting it while another deploy waits is safe: the deploy job's concurrency
# group keeps the newest pending job, and every run deploys main's head or skips.
#
# Environment: GH_TOKEN (actions: write), REPO, ATTEMPT (this run's number, default 1),
# MAX_ATTEMPT (default 3).
set -euo pipefail

: "${GH_TOKEN:?}" "${REPO:?}"
ATTEMPT="${ATTEMPT:-1}"
MAX_ATTEMPT="${MAX_ATTEMPT:-3}"
[[ "$ATTEMPT" =~ ^[1-9]$ ]] || { echo "::error title=Deploy hand-off::unexpected attempt number '$ATTEMPT'"; exit 1; }

if ((ATTEMPT >= MAX_ATTEMPT)); then
  echo "::error title=Deploy hand-off::run $ATTEMPT of $MAX_ATTEMPT couldn't reach the server either, so no new run was started. Main deploys with the next merge, or start Deploy to VPS by hand once a run gets through (#1825)."
  exit 0
fi

next=$((ATTEMPT + 1))
url=$(gh api -X POST "repos/$REPO/actions/workflows/deploy.yml/dispatches" \
  -f ref=main -f "inputs[attempt]=$next" -F return_run_details=true --jq '.html_url // empty')
echo "::warning title=Deploy hand-off::this runner couldn't reach the server, so run $next of $MAX_ATTEMPT starts on a fresh runner${url:+: $url}"
