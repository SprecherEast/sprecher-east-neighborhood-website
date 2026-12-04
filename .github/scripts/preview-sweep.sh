#!/usr/bin/env bash
# The nightly sweep of pull request previews (#1076): removes, through the restricted preview account's
# wrapper (ops/preview-wrapper.sh), what should not be on the server, and says what it removed in the job
# summary. Run by the scheduled workflow in the `preview` environment, from main's copy of the scripts, after
# `ssh vps` was set up by .github/actions/vps-ssh. It removes a preview when
#   - its pull request is not open (closed, or no such number), or
#   - it is left over without its folder (a Caddy block or a PM2 process only), even when its pull request is open, or
#   - nobody deployed it for PREVIEW_IDLE_DAYS (ops/environment.sh); the next push or a re-run brings it back.
# A preview whose process is stopped is only listed as stopped (nothing starts previews again after a reboot, see
# ops/previews.md); it is removed by the rules above in time.
#
# Order matters: the server's inventory is read FIRST and the open pull requests AFTER, so a preview created in
# between (its number is not in the inventory) is never taken for a stray. If either list fails, or any line of the
# inventory is not one this sweep knows, it stops BEFORE removing anything: an empty list from a failed call must
# never read as "no pull request is open". Just before each removal the number's line is read again and the rule
# is applied to it afresh, so a preview that was deployed (or removed) meanwhile is left alone. The job summary is
# written in every case, with the reason when the sweep stopped.
# Removing goes through `teardown <number>` only, whose number is checked as digits here and again by the
# wrapper, which makes nothing of a number but a path component. The summary names numbers, reasons and counts.
#
# Environment: GH_TOKEN (read access to pull requests), GITHUB_REPOSITORY, GITHUB_STEP_SUMMARY, optionally
# OPS_DIR (main's ops folder) and PREVIEW_SWEEP_PAUSES (seconds between tries of the first read, default "30 90").
# Whether it runs at all on a given night is preview-sweep-plan.sh's decision (#1676). A removal that fails fails
# the step after every other one was tried.
set -euo pipefail

: "${GITHUB_REPOSITORY:?}" "${GITHUB_STEP_SUMMARY:?}"
OPS_DIR="${OPS_DIR:-ops}"
# shellcheck source=../../ops/environment.sh
. "$OPS_DIR/environment.sh"
# shellcheck source=../../ops/preview-access-lib.sh
. "$OPS_DIR/preview-access-lib.sh"
# shellcheck source=preview-list-lib.sh
. "${BASH_SOURCE[0]%/*}/preview-list-lib.sh"

removed=() failed=() skipped=() stopped=()
kept=0
rows=""
stopped_because=""

write_summary() {
  {
    echo "### Pull request previews swept"
    echo
    if [ -n "$stopped_because" ]; then
      echo "**The sweep stopped before removing anything: $stopped_because.**"
    else
      echo "Removed ${#removed[@]}, kept $kept, failed ${#failed[@]}, left alone ${#skipped[@]}."
    fi
    if [ -n "$rows" ]; then
      echo
      echo "| Pull request | Result | Why |"
      echo "| --- | --- | --- |"
      printf '%s' "$rows"
    fi
    if [ "${#stopped[@]}" -gt 0 ]; then
      echo
      echo "Stopped, not removed (a push or a re-run of the deploy starts one again): ${stopped[*]}"
    fi
  } >>"$GITHUB_STEP_SUMMARY"
}
trap write_summary EXIT

stop() { # <why>
  stopped_because=$1
  echo "::error title=Preview sweep::$1"
  exit 1
}

# The first read of the list is tried again after each pause in PREVIEW_SWEEP_PAUSES (seconds; #1676), as a brief
# network blip or a short block of the runner's address otherwise fails the night. The last try runs ssh verbose,
# and when it fails too the log names the runner's public address, so the server's own logs can be matched to it.
# The re-reads before each removal are tried once: a failure there only leaves that preview for another night.
pauses="${PREVIEW_SWEEP_PAUSES-30 90}"
[[ "$pauses" =~ ^([0-9]+( |$))*$ ]] || stop "PREVIEW_SWEEP_PAUSES is not a list of whole seconds"
read_inventory() { # sets `inventory`
  local -a waits
  read -ra waits <<<"$pauses"
  local tries=$((${#waits[@]} + 1)) try
  for ((try = 1; try < tries; try++)); do
    inventory=$(preview_list) && return 0
    echo "::warning title=Preview sweep::the server did not answer (attempt $try of $tries); trying again in ${waits[try - 1]} seconds"
    sleep "${waits[try - 1]}"
  done
  # The last try is verbose, and its transcript is shown only when it fails too. ssh prints the address it
  # resolved: masked like the host name, which the log already hides.
  local name address transcript
  name=$(ssh -G vps 2>/dev/null | awk '$1 == "hostname" { print $2 }') || true
  if [ -n "$name" ]; then
    for address in $(getent ahosts "$name" 2>/dev/null | awk '{ print $1 }' | sort -u); do echo "::add-mask::$address"; done
  fi
  transcript=$(mktemp)
  if inventory=$(preview_list -v 2>"$transcript"); then
    rm -f "$transcript"
    return 0
  fi
  cat "$transcript" >&2
  rm -f "$transcript"
  address=$(curl -fsS --max-time 10 https://api.ipify.org 2>/dev/null) || address=""
  [[ "$address" =~ ^[0-9a-fA-F:.]{2,45}$ ]] || address=unknown
  echo "::error title=Preview sweep::the server did not answer (attempt $tries of $tries); this runner's public address: $address"
  return 1
}

read_inventory || stop "the server did not list its previews"
list_is_valid "$inventory" || stop "the server's list has a line this sweep does not know"
open_prs=$(gh api --paginate "repos/$GITHUB_REPOSITORY/pulls?state=open&per_page=100" --jq '.[].number') ||
  stop "the open pull requests could not be listed"
declare -A is_open=()
for number in $open_prs; do
  valid_preview_number "$number" || stop "the open pull requests came back in a form this sweep does not know"
  is_open[$number]=yes
done

limit_seconds=$((PREVIEW_IDLE_DAYS * 86400))
# Why a preview should be removed, from its parsed line (LIST_*), or nothing.
reason_to_remove() {
  if [ -z "${is_open[$LIST_NUMBER]:-}" ]; then
    echo "its pull request is not open"
  elif [ "$LIST_FOLDER" = no ]; then
    echo "left over without its folder"
  elif [ "$LIST_IDLE" -gt "$limit_seconds" ]; then
    echo "not deployed for more than $PREVIEW_IDLE_DAYS days"
  fi
}

# Decide for every line first; only then remove.
candidates=()
while IFS= read -r line; do
  [ -n "$line" ] || continue
  parse_list_line "$line"
  valid_preview_number "$LIST_NUMBER" || continue
  if [ -n "$(reason_to_remove)" ]; then
    candidates+=("$LIST_NUMBER")
  else
    kept=$((kept + 1))
    [ "$LIST_PROCESS" = online ] || stopped+=("#$LIST_NUMBER")
  fi
done <<<"$inventory"

for number in "${candidates[@]}"; do
  # The number's line right now: it may have been deployed, or removed, since the inventory was read.
  fresh=$(preview_list) && list_is_valid "$fresh" || {
    failed+=("#$number")
    rows+="| #$number | **could not be checked again** | |"$'\n'
    continue
  }
  line=$(list_line_of "$number" "$fresh")
  if [ -z "$line" ]; then
    skipped+=("#$number")
    rows+="| #$number | already gone | |"$'\n'
    continue
  fi
  parse_list_line "$line"
  reason=$(reason_to_remove)
  if [ -z "$reason" ]; then
    skipped+=("#$number")
    rows+="| #$number | left alone | it changed since the sweep began |"$'\n'
    continue
  fi
  if ssh vps "teardown $number" >/dev/null 2>&1; then
    removed+=("#$number")
    rows+="| #$number | removed | $reason |"$'\n'
  else
    failed+=("#$number")
    rows+="| #$number | **could not be removed** | $reason |"$'\n'
  fi
done

echo "::notice title=Preview sweep::removed ${#removed[@]}, kept $kept, failed ${#failed[@]}, left alone ${#skipped[@]}"
[ "${#failed[@]}" -eq 0 ] || {
  echo "::error title=Preview sweep::some previews could not be removed"
  exit 1
}
