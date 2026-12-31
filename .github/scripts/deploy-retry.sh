#!/usr/bin/env bash
# Re-runs a failed deploy once on a fresh runner when its runner got no answer from the server (#1825).
#
# Some GitHub runners get no answer from the server at all, on every port, while others connect in the
# same minute; a new runner usually gets another address and gets through. Each deploy job already
# waits for the server (wait-for-server.sh); when that gives up it leaves an error annotation titled
# "SSH" that says the server gave the runner "no answer on its SSH port". This script, run by
# deploy-retry.yml when a CI or Deploy to VPS run on main fails, looks only at the deploy's own jobs,
# so an unrelated failed check never holds a deploy back (#2226). It re-runs when all of this is true:
#   - exactly one of the deploy's jobs didn't pass, and it carries that annotation;
#   - no other job was cancelled, except by its own time limit: someone may have stopped the run;
#   - every check the deploy waits for has passed: require-checks.sh, the deploy's own gate and the one
#     place that lists them, is asked again;
#   - the run is still on the attempt that failed, and its commit is still main's head. A newer
#     commit's deploy brings this one's changes (plan-deploy.sh compares with the live commit), and a
#     late re-run could take the place of that deploy while it waits for its turn.
# Anything unclear means no re-run.
#
# GitHub's own re-run of one job also runs the jobs that depend on it, and keeps the run's commit,
# event, build and the results of all its other jobs. It re-runs once: MAX_ATTEMPT (default 2) is the
# last attempt it starts.
#
# Environment: GH_TOKEN (actions: write, checks: read), REPO, RUN_ID, ATTEMPT (the failed attempt),
# HEAD_SHA (the run's commit).
set -euo pipefail

: "${GH_TOKEN:?}" "${REPO:?}" "${RUN_ID:?}" "${ATTEMPT:?}" "${HEAD_SHA:?}"
MAX_ATTEMPT="${MAX_ATTEMPT:-2}"
MARK='no answer on its SSH port'
TIME_LIMIT='exceeded the maximum execution time'
# The ci.yml job that calls deploy.yml: GitHub names the deploy's jobs in a CI run "Deploy / <job>".
DEPLOY_JOB='Deploy'
note() { echo "::notice title=Deploy retry::$*"; }
stop() { note "$*, so nothing is re-run"; exit 0; }

# Whether a job has an annotation that matches a jq condition: <check run id> <condition>. An answer
# that can't be read ends the script, because `set -e` doesn't reach inside an `if`.
annotated() {
  local found
  found=$(gh api "repos/$REPO/check-runs/$1/annotations?per_page=100" --jq "any(.[]; $2)") || exit 1
  [ "$found" = true ]
}

[[ "$RUN_ID" =~ ^[0-9]+$ && "$ATTEMPT" =~ ^[0-9]+$ && "$MAX_ATTEMPT" =~ ^[0-9]+$ ]] ||
  { echo "::error title=Deploy retry::unexpected run id or attempt"; exit 1; }
if ((ATTEMPT >= MAX_ATTEMPT)); then
  note "attempt $ATTEMPT was already a re-run, so nothing more is started; main deploys with the next merge, or start Deploy to VPS by hand"
  exit 0
fi

# deploy|other, job id, check run id and conclusion of each job that didn't pass. In a run of
# Deploy to VPS itself no job has the prefix, and every job is the deploy's.
unfinished=$(gh api "repos/$REPO/actions/runs/$RUN_ID/attempts/$ATTEMPT/jobs?per_page=100" --jq "
  any(.jobs[]; .name | startswith(\"$DEPLOY_JOB / \")) as \$called
  | .jobs[] | select(.conclusion != \"success\" and .conclusion != \"skipped\")
  | [(if (\$called | not) or (.name | startswith(\"$DEPLOY_JOB / \")) then \"deploy\" else \"other\" end),
     .id, (.check_run_url | split(\"/\") | last), .conclusion] | @tsv")

job="" check="" conclusion="" count=0
while IFS=$'\t' read -r owner id run_check result; do
  [ -n "$owner" ] || continue
  [[ "$id" =~ ^[0-9]+$ && "$run_check" =~ ^[0-9]+$ ]] ||
    { echo "::error title=Deploy retry::unexpected job or check run id"; exit 1; }
  if [ "$owner" = deploy ]; then
    job=$id check=$run_check conclusion=$result count=$((count + 1))
  elif [ "$result" = cancelled ] && ! annotated "$run_check" ".message | contains(\"$TIME_LIMIT\")"; then
    stop "a job was cancelled, and not by its time limit"
  fi
done <<<"$unfinished"

((count > 0)) || stop "the deploy did not fail in attempt $ATTEMPT"
if ((count > 1)) || [ "$conclusion" != failure ] ||
  ! annotated "$check" ".title == \"SSH\" and (.message | contains(\"$MARK\"))"; then
  stop "the deploy stopped for another reason than an unreachable server"
fi

if ! gate=$(SHA="$HEAD_SHA" TIMEOUT_SECONDS=0 GITHUB_OUTPUT=/dev/null \
  bash "${BASH_SOURCE[0]%/*}/require-checks.sh" 2>&1); then
  stop "a check the deploy waits for has not passed (${gate##*::})"
fi

# Last, so little can change between these two answers and the re-run
latest=$(gh api "repos/$REPO/actions/runs/$RUN_ID" --jq .run_attempt)
[ "$latest" = "$ATTEMPT" ] || stop "the run was already started again"
main=$(gh api "repos/$REPO/commits/main" --jq .sha)
[ "$main" = "$HEAD_SHA" ] ||
  stop "a newer commit is on main, and its own deploy brings this run's changes"

gh api -X POST "repos/$REPO/actions/jobs/$job/rerun" >/dev/null
echo "::warning title=Deploy retry::the runner got no answer from the server, so the deploy runs again on a fresh runner: https://github.com/$REPO/actions/runs/$RUN_ID"
