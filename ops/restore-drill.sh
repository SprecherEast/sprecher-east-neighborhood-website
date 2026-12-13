#!/usr/bin/env bash
# The restore drill (#1984): proves the newest daily backup brings the site back, on the server, with nobody at a
# computer. Run as root.
#
# Usage: bash ops/restore-drill.sh [run|deploy]
#   run     (default; the weekly cron job, or by hand) restore the newest daily archive into a scratch copy of the
#           site, check it, remove it, and record the result
#   deploy  (every production deploy) run the drill when no result exists yet; otherwise report the last one, as a
#           warning when it failed or is older than RESTORE_DRILL_MAX_AGE_DAYS. Always exits 0: a drill never turns a
#           deploy red
# Exit status of `run`: 0 passed, 1 failed (the message says why), 75 not run (another drill running, too little memory
# or disk, or no archive yet; nothing recorded).
#
# How a run works, like ops/preview-copy.sh (#1397) does for a preview's content:
#   1. The newest archive in $BACKUP_ROOT/daily is unpacked, without its copy of .env.local, into a new folder inside a
#      root-only one (RESTORE_DRILL_DIR). The database copy must pass SQLite's integrity check.
#   2. A scratch app folder holds links to production's current release (main's reviewed code), except for what must
#      be the drill's own: a copy of the build (.next without its cache and without the pages Next.js saved, in
#      .next/server/app and .next/server/route-cache, so every page is rendered from the restored database and
#      production's are never touched), public/ with the archive's media, and no settings file at all.
#   3. The release's migrations run on the scratch database, then `next start` serves it on 127.0.0.1 at
#      RESTORE_DRILL_PORT, with a minimal environment: random secrets, no SMTP_HOST (mail is only logged), Cloudflare's
#      Turnstile test keys and no analytics, GitHub or sign-in keys. It holds no key of production's and sends no mail,
#      and it answers on loopback only. It runs at low priority, with a capped heap, and is the first the kernel stops
#      when memory runs out, so production keeps its share.
#   4. ops/restore-drill-check.mjs checks the home page, the admin sign-in, the newest post and event, and the media.
#   5. The app is stopped and the folder deleted, on success and on every failure (a trap), and the result goes to
#      RESTORE_DRILL_STATUS. The whole run has one time limit (RESTORE_DRILL_SECONDS), below the deploy step's, so it
#      ends itself and cleans up. A run killed outright (no trap runs) leaves its folder and maybe its app: the next run
#      stops any process working in a run folder, then removes the folder, before anything else.
# The app's own output goes to the root-only log (RESTORE_DRILL_LOG), never to this script's output: the deploy log is
# public. This script prints numbers, the archive's name and fixed words only.
set -Eeuo pipefail

here=$(cd "$(dirname "$0")" && pwd -P)
# shellcheck source=lib.sh
. "$here/lib.sh"
# shellcheck source=secret-lib.sh
. "$here/secret-lib.sh"
# shellcheck source=preview-access-lib.sh
. "$here/preview-access-lib.sh" # the backup helpers shared with preview-copy.sh
SECURE_PATH="$ROOT_SECURE_PATH"

MODE="${1:-run}"
case "$MODE" in
  run | deploy) ;;
  *)
    echo "usage: $0 [run|deploy]" >&2
    exit 2
    ;;
esac
umask 077

MEMINFO="${MEMINFO:-/proc/meminfo}"
PROC_DIR="${PROC_DIR:-/proc}"
STOP_SECONDS=15

# ---- deploy: run once, then only report. ----

if [ "$MODE" = deploy ]; then
  if [ ! -f "$RESTORE_DRILL_STATUS" ]; then
    bash "$0" run || true
    exit 0
  fi
  result=$(sed -n 's/^result=//p' "$RESTORE_DRILL_STATUS" | tail -n 1)
  time=$(sed -n 's/^time=//p' "$RESTORE_DRILL_STATUS" | tail -n 1)
  archive=$(sed -n 's/^archive=//p' "$RESTORE_DRILL_STATUS" | tail -n 1)
  detail=$(sed -n 's/^detail=//p' "$RESTORE_DRILL_STATUS" | tail -n 1)
  then_s=$(date -u -d "$time" +%s 2>/dev/null || echo 0)
  age_days=$((($(date -u +%s) - then_s) / 86400))
  if [ "$result" != ok ]; then
    report "WARNING: the last restore drill ($time, $archive) failed: $detail"
  elif [[ "$detail" == *"the archive has no settings file"* ]]; then
    report "WARNING: the last restore drill ($time, $archive, $age_days days ago) passed, but the archive has no settings file: $detail"
  elif [ "$age_days" -gt "$RESTORE_DRILL_MAX_AGE_DAYS" ]; then
    report "WARNING: the last restore drill passed but is $age_days days old (the limit is $RESTORE_DRILL_MAX_AGE_DAYS); the weekly job may not be running"
  else
    report "restore drill ok $age_days days ago ($archive): $detail"
  fi
  exit 0
fi

# ---- run ----

start_s=$(date -u +%s)
start_deadline "$RESTORE_DRILL_SECONDS"
archive_name=""

write_status() { # <ok|failed> <fixed text>
  mkdir -p "$(dirname "$RESTORE_DRILL_STATUS")"
  {
    printf 'result=%s\ntime=%s\narchive=%s\nseconds=%s\ndetail=%s\n' "$1" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
      "${archive_name:-none}" "$(($(date -u +%s) - start_s))" "$2"
  } >"$RESTORE_DRILL_STATUS.tmp" && mv -f "$RESTORE_DRILL_STATUS.tmp" "$RESTORE_DRILL_STATUS" || true
}

fail() { # <fixed reason>
  local reason="${1:-the checks failed without a reason}"
  write_status failed "$reason"
  report "ERROR: restore drill failed${archive_name:+ ($archive_name)}: $reason"
  exit 1
}
skip() { # <fixed reason>; nothing is recorded: the drill did not happen
  report "WARNING: restore drill not run: $1"
  exit 75
}

work=""
app_pid=""
step_pid=""
locked=no
# Each long step runs in the background while the script waits for it, so a signal to the drill is handled at once
# (bash runs a trap only after a foreground command ends), and the trap can stop the step. No step keeps the lock.
step() { # <command...>; its status
  "$@" </dev/null 8>&- &
  step_pid=$!
  local status=0
  wait "$step_pid" || status=$?
  step_pid=""
  return "$status"
}
stop_step() {
  [ -n "$step_pid" ] || return 0
  pkill -TERM -P "$step_pid" 2>/dev/null || true
  kill -TERM "$step_pid" 2>/dev/null || true
  for _ in $(seq "$STOP_SECONDS"); do
    kill -0 "$step_pid" 2>/dev/null || break
    sleep 1
  done
  pkill -KILL -P "$step_pid" 2>/dev/null || true
  kill -KILL "$step_pid" 2>/dev/null || true
  wait "$step_pid" 2>/dev/null || true
  step_pid=""
}
stop_app() { # the app was started in a session of its own: its process group is its id
  [ -n "$app_pid" ] || return 0
  kill -TERM -- "-$app_pid" 2>/dev/null || kill -TERM "$app_pid" 2>/dev/null || true
  for _ in $(seq "$STOP_SECONDS"); do
    kill -0 -- "-$app_pid" 2>/dev/null || kill -0 "$app_pid" 2>/dev/null || break
    sleep 1
  done
  kill -KILL -- "-$app_pid" 2>/dev/null || kill -KILL "$app_pid" 2>/dev/null || true
  wait "$app_pid" 2>/dev/null || true
  app_pid=""
}
cleanup() {
  trap - EXIT
  stop_step
  stop_app
  # The app's last lines, for whoever looks on the server (root-only); then the folder, which holds residents' data.
  if [ -n "$work" ] && [ -f "$work/app.log" ]; then
    touch "$RESTORE_DRILL_LOG" 2>/dev/null && chmod 600 "$RESTORE_DRILL_LOG" 2>/dev/null &&
      { echo "== $(date -u +%Y-%m-%dT%H:%M:%SZ) ${archive_name:-}"; tail -n 200 "$work/app.log"; } >>"$RESTORE_DRILL_LOG" 2>/dev/null || true
  fi
  [ -z "$work" ] || rm -rf -- "$work"
  # The log keeps the last runs only (trimmed by the run that holds the lock, so another run's output is never lost).
  if [ "$locked" = yes ] && [ -f "$RESTORE_DRILL_LOG" ] && [ "$(wc -l <"$RESTORE_DRILL_LOG")" -gt 5000 ]; then
    tail -n 2000 "$RESTORE_DRILL_LOG" >"$RESTORE_DRILL_LOG.tmp" 2>/dev/null && mv -f "$RESTORE_DRILL_LOG.tmp" "$RESTORE_DRILL_LOG" || true
  fi
}
trap cleanup EXIT
# A signal, or a lost link to whoever reads this output (the deploy's ssh: a write then raises SIGPIPE), ends the run
# through the trap above, so the app is stopped and the folder removed.
trap 'exit 130' HUP INT TERM
trap 'exit 141' PIPE
on_unexpected_error() {
  [ "$BASH_SUBSHELL" -eq 0 ] || return 0
  trap - ERR
  fail "stopped unexpectedly at line $1 of restore-drill.sh"
}
trap 'on_unexpected_error $LINENO' ERR

# Error output from the tools the drill runs (a path, a media file's name) goes to the root-only log, not to the deploy
# log, which is public.
if mkdir -p "$(dirname "$RESTORE_DRILL_LOG")" 2>/dev/null && touch "$RESTORE_DRILL_LOG" 2>/dev/null &&
  chmod 600 "$RESTORE_DRILL_LOG" 2>/dev/null; then
  exec 2>>"$RESTORE_DRILL_LOG"
fi

# Production comes first: the drill and everything it starts run at the lowest CPU and disk priority and are the
# first the kernel stops when memory runs out. Children inherit all three.
renice -n 19 -p $$ >/dev/null 2>&1 || true
ionice -c 3 -p $$ >/dev/null 2>&1 || true
choom -n 1000 -p $$ >/dev/null 2>&1 || true

# One drill at a time (the weekly job and a deploy can overlap). Nothing the drill starts keeps the lock (8>&-).
mkdir -p "$BACKUP_ROOT"
exec 8>"$BACKUP_ROOT/.restore-drill.lock"
flock -n 8 || skip "another restore drill is running"
locked=yes

# The scratch folder: root's, private, never a link.
if [ ! -e "$RESTORE_DRILL_DIR" ] && [ ! -L "$RESTORE_DRILL_DIR" ]; then mkdir -m 700 -- "$RESTORE_DRILL_DIR"; fi
[ -d "$RESTORE_DRILL_DIR" ] && [ ! -L "$RESTORE_DRILL_DIR" ] && root_only_writable "$RESTORE_DRILL_DIR" ||
  fail "the scratch folder is not root's alone"
chmod 700 -- "$RESTORE_DRILL_DIR"
drill_real=$(realpath -- "$RESTORE_DRILL_DIR")

# A run killed outright left its app running from a run folder, and the folder: stop every process working in one
# (its working folder is there, even once deleted), then remove the folders. Nothing else runs while this one holds
# the lock.
stop_leftovers() {
  local proc cwd pids=()
  for proc in "$PROC_DIR"/[0-9]*; do
    cwd=$(readlink -- "$proc/cwd" 2>/dev/null) || continue
    case "$cwd" in "$drill_real"/run.*) pids+=("${proc##*/}") ;; esac
  done
  [ "${#pids[@]}" -gt 0 ] || return 0
  kill -TERM -- "${pids[@]}" 2>/dev/null || true
  for _ in $(seq "$STOP_SECONDS"); do
    kill -0 -- "${pids[@]}" 2>/dev/null || return 0
    sleep 1
  done
  kill -KILL -- "${pids[@]}" 2>/dev/null || true
}
stop_leftovers
find "$RESTORE_DRILL_DIR" -mindepth 1 -maxdepth 1 -name 'run.*' -exec rm -rf -- {} +

# The newest daily archive (newest_daily_archive, preview-access-lib.sh: root's, named as ops/backup.sh names it).
archive_status=0
archive=$(newest_daily_archive "$BACKUP_ROOT/daily") || archive_status=$?
case "$archive_status" in
  0) ;;
  3) fail "the daily backup folder is not root's alone" ;;
  4) fail "no daily backup is named as the backup step names it" ;;
  *) fail "the newest daily backup is not root's alone" ;;
esac
[ -n "$archive" ] || skip "there is no daily archive yet"
archive_name=${archive##*/}

# Production's current release: main's reviewed code, which the drill runs.
release_status=0
release=$(production_release "$APP_DIR") || release_status=$?
case "$release_status" in
  0) ;;
  1) fail "production has no current release" ;;
  *) fail "production's current release is not in its releases folder" ;;
esac
[ -f "$release/.next/BUILD_ID" ] && [ -e "$release/node_modules/.bin/next" ] && [ -e "$release/node_modules/.bin/payload" ] &&
  [ -f "$CODE_DIR/ops/restore-drill-check.mjs" ] || fail "production's current release is incomplete"
build_id=$(cat "$release/.next/BUILD_ID")
node=$(command -v node) || fail "node was not found"
node_dir=$(dirname "$node")

# Room: a second copy of the app needs memory, and the unpacked archive plus a copy of the build need disk on top of
# production's floor (enough_disk), so the live site never runs short.
mem_kb=$(awk '$1 == "MemAvailable:" { print $2 }' "$MEMINFO" 2>/dev/null || true)
[ "${mem_kb:-0}" -ge "$RESTORE_DRILL_MIN_MEM_KB" ] ||
  skip "only $((${mem_kb:-0} / 1024)) MB of memory is free and it needs $((RESTORE_DRILL_MIN_MEM_KB / 1024)) MB"
port_is_free "$RESTORE_DRILL_PORT" || skip "port $RESTORE_DRILL_PORT is in use"
work=$(mktemp -d "$RESTORE_DRILL_DIR/run.XXXXXX")
mkdir -p "$work/backup" "$work/app/public" "$work/home" "$work/tmp"
step measure_backup "$here" "$archive" "$BACKUP_MAX_UNPACKED_BYTES" "$(time_left)" >"$work/size" ||
  fail "the newest daily backup could not be measured, or is too big"
unpacked=$(cat "$work/size")
build_bytes=$(du -sb --exclude="$release/.next/cache" --exclude="$release/.next/server/route-cache" -- "$release/.next" | cut -f1)
enough_disk "$RESTORE_DRILL_DIR" $((unpacked + build_bytes)) ||
  skip "there is not enough free disk to unpack the backup and keep production's floor"

# ---- 1. The archive, without its settings file (unpack_backup, preview-access-lib.sh). ----
# The archive is read three times: measured (above), listed for the settings file, unpacked.

has_env=no
step timeout -k 10 "$(time_left)" tar -tzf "$archive" >"$work/members" 2>/dev/null || fail "the archive could not be listed"
if grep -qxE '(\./)?env\.local' "$work/members"; then has_env=yes; fi
unpack_status=0
step unpack_backup "$archive" "$work/backup" "$(time_left)" || unpack_status=$?
case "$unpack_status" in
  0) ;;
  1) fail "the archive could not be unpacked" ;;
  2) fail "the archive has no database, or its database is a link" ;;
  *) fail "the archive's media is not a folder" ;;
esac
mkdir -p "$work/backup/media"
step timeout -k 10 "$(time_left)" env -C "$release" "$node" -e '
  const { createClient } = require("@libsql/client")
  const db = createClient({ url: "file:" + process.argv[1] })
  db.execute("PRAGMA integrity_check")
    .then((r) => process.exit(String(r.rows[0]?.[0] ?? "") === "ok" ? 0 : 1), () => process.exit(1))
' "$work/backup/payload.db" >/dev/null 2>&1 || fail "the database in the archive failed SQLite's integrity check"

# ---- 2. The scratch app: links to the release, its own build copy, media and no settings file. ----

shopt -s dotglob nullglob
for entry in "$release"/*; do
  case "${entry##*/}" in
    .next | .env* | data | public) ;;
    *) ln -s -- "$entry" "$work/app/${entry##*/}" ;;
  esac
done
for entry in "$release/public"/*; do
  [ "${entry##*/}" = media ] || ln -s -- "$entry" "$work/app/public/${entry##*/}"
done
ln -s -- "$work/backup/media" "$work/app/public/media"
# Next.js keeps the pages it saves outside .next/cache: those made at build time beside the code in .next/server/app,
# and those it refreshes while the site runs (from production's live database, so they change during the copy) in
# .next/server/route-cache. The copy leaves out .next/cache and .next/server/route-cache, and the saved pages in
# .next/server/app are removed from it, so the scratch app renders each page from the restored database; the check
# also refuses a page answered from a saved copy.
mkdir -p "$work/app/.next/server"
build=()
server=()
for entry in "$release/.next"/*; do
  case "${entry##*/}" in
    cache) ;;
    server) for part in "$entry"/*; do [ "${part##*/}" = route-cache ] || server+=("$part"); done ;;
    *) build+=("$entry") ;;
  esac
done
shopt -u dotglob nullglob
{ [ "${#build[@]}" = 0 ] || step timeout -k 10 "$(time_left)" cp -a -- "${build[@]}" "$work/app/.next/"; } &&
  { [ "${#server[@]}" = 0 ] || step timeout -k 10 "$(time_left)" cp -a -- "${server[@]}" "$work/app/.next/server/"; } ||
  fail "the build could not be copied"
if [ -d "$work/app/.next/server/app" ]; then
  find "$work/app/.next/server/app" -depth \( -type d -name '*.segments' -exec rm -rf -- {} + \) -o \
    \( -type f \( -name '*.html' -o -name '*.rsc' -o -name '*.meta' -o -name '*.body' \) -delete \) ||
    fail "the build's saved pages could not be removed"
fi

# ---- 3. Migrate and start, with a minimal environment. ----

secret=$(new_secret) && preview_secret=$(new_secret) || fail "could not make the throwaway secrets"
server_url=$(site_url)
run_env=(env -i -C "$work/app" PATH="$node_dir:$SECURE_PATH" HOME="$work/home" TMPDIR="$work/tmp" LC_ALL=C.UTF-8
  NODE_ENV=production NODE_OPTIONS="--no-deprecation --max-old-space-size=$RESTORE_DRILL_HEAP_MB" NEXT_TELEMETRY_DISABLED=1
  DATABASE_URI="file:$work/backup/payload.db" PAYLOAD_SECRET="$secret" PREVIEW_SECRET="$preview_secret"
  NEXT_PUBLIC_SERVER_URL="$server_url" SMTP_HOST= CONTACT_NOTIFY_EMAIL=restore-drill@example.com
  NEXT_PUBLIC_TURNSTILE_SITE_KEY="$PREVIEW_TURNSTILE_SITE_KEY" TURNSTILE_SECRET_KEY="$PREVIEW_TURNSTILE_SECRET_KEY")

step timeout -k 10 "$(time_left)" "${run_env[@]}" "$work/app/node_modules/.bin/payload" migrate \
  >>"$work/app.log" 2>&1 || fail "the release's migrations did not run on the restored database"

setsid "${run_env[@]}" PORT="$RESTORE_DRILL_PORT" "$work/app/node_modules/.bin/next" start "$work/app" \
  -H 127.0.0.1 -p "$RESTORE_DRILL_PORT" </dev/null >>"$work/app.log" 2>&1 8>&- &
app_pid=$!

# ---- 4. The checks. ----

up_seconds=$(time_left)
[ "$up_seconds" -le "$RESTORE_DRILL_UP_SECONDS" ] || up_seconds=$RESTORE_DRILL_UP_SECONDS
check_status=0
RESTORE_DRILL_UP_SECONDS="$up_seconds" step timeout -k 10 "$(time_left)" "$node" "$CODE_DIR/ops/restore-drill-check.mjs" \
  "http://127.0.0.1:$RESTORE_DRILL_PORT" "$build_id" "$work/backup/media" >"$work/check" 2>/dev/null || check_status=$?
# Only the check's own line: fixed words and numbers.
check_line=$(grep -E '^restore drill check(s passed| failed): [0-9A-Za-z ,;()-]+$' "$work/check" | tail -n 1 || true)
case "$check_status" in
  0) [ -n "$check_line" ] || fail "the checks gave no result" ;;
  124 | 137) fail "the checks did not finish within the drill's time limit" ;;
  *) fail "${check_line#restore drill check failed: }" ;;
esac

# ---- 5. Stop, record, report. ----

stop_app
offsite_result=$(sed -n 's/^result=//p' "$OFFSITE_STATUS" 2>/dev/null | tail -n 1 || true)
offsite_file=$(sed -n 's/^file=//p' "$OFFSITE_STATUS" 2>/dev/null | tail -n 1 || true)
case "$offsite_result:$offsite_file" in
  ":") offsite="no off-site copy is recorded yet" ;;
  *:"$archive_name".*) offsite="the newest off-site copy in Google Drive was sealed from this same archive" ;;
  ok:?*) offsite="the newest off-site copy in Google Drive was sealed from an earlier archive" ;;
  *) offsite="the last off-site run did not record a copy, so which archive Google Drive holds is not known" ;;
esac
settings="the archive holds the settings file"
if [ "$has_env" != yes ]; then
  settings="the archive has no settings file"
  report "WARNING: the newest daily backup ($archive_name) has no settings file, so a restore from it would need the settings made again"
fi
detail="restored and served in $(($(date -u +%s) - start_s)) s from production's current release; ${check_line#restore drill checks passed: }; $settings; $offsite"
write_status ok "$detail"
report "restore drill ok ($archive_name): $detail"
