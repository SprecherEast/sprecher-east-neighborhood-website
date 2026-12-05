#!/usr/bin/env bash
# Decides whether tonight's pull request preview sweep needs to look at the server (#1676). A preview is already
# removed when its pull request closes (preview.yml), so the sweep is a safety net, and most nights nothing can need
# cleaning: then it ends green without connecting, so a brief network blip can't fail it. It asks GitHub only, with
# the job's read token, never the server, and writes `look=true|false` to $GITHUB_OUTPUT and why to the job summary.
#
# It looks when any of these holds (the first that does is the reason given):
#   - the run was started by hand;
#   - there is no earlier successful sweep, or the last one started more than 36 hours ago (a night failed);
#   - it is the weekly full check: no successful sweep has started since 00:00 UTC of the latest
#     PREVIEW_SWEEP_FULL_WEEKDAY (1 to 7, Monday to Sunday), so a missed or failed run that day is made up the next
#     night. It catches what GitHub can't show, such as a `preview` label taken off an open pull request or a stray
#     left by hand;
#   - a pull request carrying `preview` closed since three hours before the last successful sweep started (the
#     margin covers the search index's delay and a late deploy that put a closed pull request live again, see
#     ops/previews.md), so a removal that failed, was cancelled or was undone is caught;
#   - an open pull request carrying `preview` is older than PREVIEW_IDLE_DAYS (ops/environment.sh), so its
#     preview could be idle (a preview can't be idle longer than its pull request is old).
# Any answer it can't read means look, never skip: the sweep itself stops before removing anything it can't check.
#
# Environment: GH_TOKEN (read access to actions and pull requests), GITHUB_REPOSITORY, GITHUB_EVENT_NAME,
# GITHUB_OUTPUT, optionally GITHUB_STEP_SUMMARY, OPS_DIR (main's ops folder), PREVIEW_SWEEP_FULL_WEEKDAY (default
# 7, Sunday) and NOW_EPOCH (seconds since 1970, for tests).
set -euo pipefail

: "${GITHUB_REPOSITORY:?}" "${GITHUB_OUTPUT:?}"
OPS_DIR="${OPS_DIR:-ops}"
# shellcheck source=../../ops/environment.sh
. "$OPS_DIR/environment.sh"

now="${NOW_EPOCH:-$(date -u +%s)}"
full_weekday="${PREVIEW_SWEEP_FULL_WEEKDAY:-7}"
[[ "$now" =~ ^[0-9]+$ && "$full_weekday" =~ ^[1-7]$ ]] || {
  echo "::error title=Preview sweep::NOW_EPOCH or PREVIEW_SWEEP_FULL_WEEKDAY is not valid"
  exit 1
}

decide() { # <true|false> <why, plain text>
  echo "look=$1" >>"$GITHUB_OUTPUT"
  local said
  if [ "$1" = true ]; then said="The server needed a look: $2."; else said="The sweep did not connect to the server: $2."; fi
  echo "::notice title=Preview sweep::$said"
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then # when it looks, the sweep's own summary follows under its heading
    if [ "$1" = true ]; then printf '%s\n\n' "$said"; else printf '### Pull request previews swept\n\n%s\n' "$said"; fi \
      >>"$GITHUB_STEP_SUMMARY"
  fi
  exit 0
}
iso() { date -u -d "@$1" +%Y-%m-%dT%H:%M:%S+00:00; } # the search's own date form
# How many pull requests match a search; fails unless GitHub answers with a complete count. A search that ran out
# of time answers with `incomplete_results` and a partial count, even zero, so that answer counts as unreadable.
count() { # <search qualifiers>
  local n
  n=$(gh api -X GET search/issues -f q="repo:$GITHUB_REPOSITORY is:pr $1" -f per_page=1 \
    --jq 'if .incomplete_results then "incomplete" else .total_count end') &&
    [[ "$n" =~ ^[0-9]+$ ]] && printf '%s' "$n"
}

[ "${GITHUB_EVENT_NAME:-}" != workflow_dispatch ] || decide true "started by hand"

# main's runs only: a run by hand on another branch uses that branch's copy of the workflow
last=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/preview-sweep.yml/runs?branch=main&status=success&per_page=1" \
  --jq '.workflow_runs[0].run_started_at // empty') || decide true "GitHub could not be read"
[ -n "$last" ] || decide true "no earlier successful sweep"
last_epoch=$(date -u -d "$last" +%s 2>/dev/null) || decide true "GitHub could not be read"
[ $((now - last_epoch)) -le $((36 * 3600)) ] || decide true "a night’s sweep did not succeed"
today=$((now - now % 86400))
week_start=$((today - ($(date -u -d "@$now" +%u) - full_weekday + 7) % 7 * 86400)) # 00:00 UTC of the latest full day
[ "$last_epoch" -ge "$week_start" ] || decide true "the weekly full check"

closed=$(count "is:closed label:preview closed:>=$(iso $((last_epoch - 3 * 3600)))") ||
  decide true "GitHub could not be read"
[ "$closed" -eq 0 ] || decide true "a preview pull request closed since the last successful sweep"
idle=$(count "is:open label:preview created:<=$(iso $((now - PREVIEW_IDLE_DAYS * 86400)))") ||
  decide true "GitHub could not be read"
[ "$idle" -eq 0 ] || decide true "an open preview pull request is older than $PREVIEW_IDLE_DAYS days"

decide false "no preview pull request closed since the last successful sweep, and none open is older than $PREVIEW_IDLE_DAYS days"
