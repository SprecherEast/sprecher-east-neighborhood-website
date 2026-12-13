#!/usr/bin/env bash
# Writes the public summary of the off-site backup's health (#1577, ops/offsite-backup.md, "The alert"). Run as root
# by the off-site job's cron lines (right after the weekly run, and every 6 hours) and by every deploy
# (ops/install-offsite-backup.sh), so the summary is never older than 6 hours while the server's jobs run.
#
# Usage: bash ops/offsite-health.sh [not-set-up|failed]
#   not-set-up  writes that state without checking: the installer, when the key or the credential is missing
#   failed      writes that state without checking: the installer, when it took the job away, or a credential
#               failed or was refused with no job left running to keep the summary true
#
# It runs the read-only check (offsite-backup.sh check), whose messages it passes through unchanged, and writes
# OFFSITE_PUBLIC_STATUS as one line of JSON with two values only:
#   {"state":"ok|failed|not-set-up","checked":"<UTC time of this check>"}
# The site answers that file at /api/status/backup and an hourly GitHub workflow reads it
# (.github/workflows/backup-watch.yml), so it is public: no copy's name, hash, reason or path ever goes in it.
# A check that runs out of time is `failed`. The file is replaced whole (a new file renamed over it), readable by
# everyone, in a folder anyone can enter. Exit status: the check's own (0 ok, 1 failed, 78 not set up).
set -Eeuo pipefail

. "$(dirname "$0")/lib.sh"
. "$(dirname "$0")/offsite-lib.sh"

check_status=0
case "${1:-}" in
  not-set-up) check_status=78 ;;
  failed) check_status=1 ;;
  *) timeout "$OFFSITE_CHECK_TOTAL_SECONDS" bash "$(dirname "$0")/offsite-backup.sh" check || check_status=$? ;;
esac
case "$check_status" in
  0) state=ok ;;
  78) state=not-set-up ;;
  *) state=failed ;;
esac

folder=$(dirname "$OFFSITE_PUBLIC_STATUS")
mkdir -p "$folder"
chmod 755 "$folder"
tmp=$(mktemp "$folder/.offsite-health.XXXXXX")
trap 'rm -f "$tmp"' EXIT
printf '{"state":"%s","checked":"%s"}\n' "$state" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >"$tmp"
chmod 644 "$tmp"
mv -f "$tmp" "$OFFSITE_PUBLIC_STATUS"
exit "$check_status"
