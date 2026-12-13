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
#      be the drill's own: a copy of the build (.next, which Next.js writes its page cache into, so the drill never
#      touches production's), public/ with the archive's media, and no settings file at all.
#   3. The release's migrations run on the scratch database, then `next start` serves it on 127.0.0.1 at
#      RESTORE_DRILL_PORT, with a minimal environment: random secrets, no SMTP_HOST (mail is only logged), Cloudflare's
#      Turnstile test keys and no analytics, GitHub or sign-in keys. Nothing in it can reach a resident or the internet.
#   4. ops/restore-drill-check.mjs checks the home page, the admin sign-in, the newest post and event, and the media.
#   5. The app is stopped and the folder deleted, on success and on every failure (a trap), and the result goes to
#      RESTORE_DRILL_STATUS. A run that was killed leaves a folder the next run removes first.
# The app's own output goes to the root-only log (RESTORE_DRILL_LOG), never to this script's output: the deploy log is
# public. This script prints numbers, the archive's name and fixed words only.
set -Eeuo pipefail

. "$(dirname "$0")/lib.sh"
. "$(dirname "$0")/secret-lib.sh"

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
FREE_FLOOR_KB="${PREVIEW_FREE_FLOOR_KB:-3145728}" # production's disk floor (environment.sh)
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
  elif [ "$age_days" -gt "$RESTORE_DRILL_MAX_AGE_DAYS" ]; then
    report "WARNING: the last restore drill passed but is $age_days days old (the limit is $RESTORE_DRILL_MAX_AGE_DAYS); the weekly job may not be running"
  else
    report "restore drill ok $age_days days ago ($archive): $detail"
  fi
  exit 0
fi

# ---- run ----

start_s=$(date -u +%s)
archive_name=""

write_status() { # <ok|failed> <fixed text>
  mkdir -p "$(dirname "$RESTORE_DRILL_STATUS")"
  {
    printf 'result=%s\ntime=%s\narchive=%s\nseconds=%s\ndetail=%s\n' "$1" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
      "${archive_name:-none}" "$(($(date -u +%s) - start_s))" "$2"
  } >"$RESTORE_DRILL_STATUS.tmp" && mv -f "$RESTORE_DRILL_STATUS.tmp" "$RESTORE_DRILL_STATUS" || true
}

fail() { # <fixed reason>
  report "ERROR: restore drill failed${archive_name:+ ($archive_name)}: $1"
  write_status failed "$1"
  exit 1
}
skip() { # <fixed reason>; nothing is recorded: the drill did not happen
  report "WARNING: restore drill not run: $1"
  exit 75
}

work=""
app_pid=""
stop_app() {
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
  stop_app
  # The app's last lines, for whoever looks on the server (root-only); then the folder, which holds residents' data.
  if [ -n "$work" ] && [ -f "$work/app.log" ]; then
    { echo "== $(date -u +%Y-%m-%dT%H:%M:%SZ) ${archive_name:-}"; tail -n 200 "$work/app.log"; } >>"$RESTORE_DRILL_LOG" 2>/dev/null || true
    chmod 600 "$RESTORE_DRILL_LOG" 2>/dev/null || true
  fi
  [ -z "$work" ] || rm -rf -- "$work"
}
trap cleanup EXIT
trap 'exit 130' HUP INT TERM
on_unexpected_error() {
  [ "$BASH_SUBSHELL" -eq 0 ] || return 0
  trap - ERR
  fail "stopped unexpectedly at line $1 of restore-drill.sh"
}
trap 'on_unexpected_error $LINENO' ERR

# One drill at a time (the weekly job and a deploy can overlap).
mkdir -p "$BACKUP_ROOT"
exec 8>"$BACKUP_ROOT/.restore-drill.lock"
flock -n 8 || skip "another restore drill is running"

# The newest archive named as ops/backup.sh names it (BACKUP_ARCHIVE_PATTERN, environment.sh); other files are ignored.
archive=""
while IFS= read -r -d '' candidate; do
  [[ "${candidate##*/}" =~ $BACKUP_ARCHIVE_PATTERN ]] && archive="$candidate"
done < <({ find "$BACKUP_ROOT/daily" -mindepth 1 -maxdepth 1 -type f -name 'sprecher-east-*.tar.gz' -print0 2>/dev/null || true; } | sort -z)
[ -n "$archive" ] || skip "there is no daily archive yet"
archive_name=$(basename "$archive")

# Production's current release: main's reviewed code, which the drill runs.
[ -L "$APP_DIR/current" ] || fail "production has no current release"
release=$(readlink -f -- "$APP_DIR/current")
case "$release" in "$(realpath -m -- "$APP_DIR")/releases/"?*) ;; *) fail "production's current release is not in its releases folder" ;; esac
[ -f "$release/.next/BUILD_ID" ] && [ -e "$release/node_modules/.bin/next" ] && [ -e "$release/node_modules/.bin/payload" ] &&
  [ -f "$CODE_DIR/ops/restore-drill-check.mjs" ] || fail "production's current release is incomplete"
build_id=$(cat "$release/.next/BUILD_ID")
node=$(command -v node) || fail "node was not found"
node_dir=$(dirname "$node")

# Room: a second copy of the app needs memory, and the unpacked archive plus a copy of the build need disk, on top of
# production's floor, so the live site never runs short.
mem_kb=$(awk '$1 == "MemAvailable:" { print $2 }' "$MEMINFO" 2>/dev/null || true)
[ "${mem_kb:-0}" -ge "$RESTORE_DRILL_MIN_MEM_KB" ] ||
  skip "only $((${mem_kb:-0} / 1024)) MB of memory is free and it needs $((RESTORE_DRILL_MIN_MEM_KB / 1024)) MB"
port_is_free "$RESTORE_DRILL_PORT" || skip "port $RESTORE_DRILL_PORT is in use"
mkdir -p "$RESTORE_DRILL_DIR"
chmod 700 "$RESTORE_DRILL_DIR"
unpacked_kb=$(tar -tvzf "$archive" 2>/dev/null | awk '{ s += $3 } END { printf "%d", s / 1024 + 1 }') ||
  fail "the archive could not be read"
build_kb=$(du -sk --exclude=cache "$release/.next" | cut -f1)
free_kb=$(df -Pk "$RESTORE_DRILL_DIR" | awk 'NR == 2 { print $4 }')
[ "$free_kb" -ge $((unpacked_kb + build_kb + FREE_FLOOR_KB)) ] ||
  skip "it needs $(((unpacked_kb + build_kb) / 1024)) MB of disk on top of production's floor, and only $((free_kb / 1024)) MB is free"

# A killed run left its folder; nothing else runs while this one holds the lock.
find "$RESTORE_DRILL_DIR" -mindepth 1 -maxdepth 1 -name 'run.*' -exec rm -rf -- {} +
work=$(mktemp -d "$RESTORE_DRILL_DIR/run.XXXXXX")
mkdir -p "$work/backup" "$work/app/public" "$work/home" "$work/tmp"

# ---- 1. The archive, without its settings file. ----

tar -tzf "$archive" >"$work/listing" 2>/dev/null || fail "the archive could not be read"
grep -qxE '(\./)?payload\.db' "$work/listing" || fail "the archive has no database"
has_env=no
grep -qxE '(\./)?env\.local' "$work/listing" && has_env=yes
tar -xzf "$archive" -C "$work/backup" --no-same-owner --no-same-permissions --exclude=env.local --exclude=./env.local \
  2>/dev/null || fail "the archive could not be unpacked"
rm -f -- "$work/backup/env.local"
mkdir -p "$work/backup/media"
(cd "$release" && "$node" -e '
  const { createClient } = require("@libsql/client")
  const db = createClient({ url: "file:" + process.argv[1] })
  db.execute("PRAGMA integrity_check")
    .then((r) => process.exit(String(r.rows[0]?.[0] ?? "") === "ok" ? 0 : 1), () => process.exit(1))
' "$work/backup/payload.db") </dev/null >/dev/null 2>&1 || fail "the database in the archive failed SQLite's integrity check"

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
mkdir "$work/app/.next"
for entry in "$release/.next"/*; do
  [ "${entry##*/}" = cache ] || cp -a -- "$entry" "$work/app/.next/"
done
shopt -u dotglob nullglob

# ---- 3. Migrate and start, with a minimal environment. ----

secret=$(new_secret) && preview_secret=$(new_secret) || fail "could not make the throwaway secrets"
server_url=$(site_url)
run_env=(env -i PATH="$node_dir:/usr/sbin:/usr/bin:/sbin:/bin" HOME="$work/home" TMPDIR="$work/tmp" LC_ALL=C.UTF-8
  NODE_ENV=production NODE_OPTIONS=--no-deprecation NEXT_TELEMETRY_DISABLED=1
  DATABASE_URI="file:$work/backup/payload.db" PAYLOAD_SECRET="$secret" PREVIEW_SECRET="$preview_secret"
  NEXT_PUBLIC_SERVER_URL="$server_url" SMTP_HOST= CONTACT_NOTIFY_EMAIL=restore-drill@example.com
  NEXT_PUBLIC_TURNSTILE_SITE_KEY="$PREVIEW_TURNSTILE_SITE_KEY" TURNSTILE_SECRET_KEY="$PREVIEW_TURNSTILE_SECRET_KEY")

(cd "$work/app" && exec timeout -k 10 300 "${run_env[@]}" "$work/app/node_modules/.bin/payload" migrate) \
  </dev/null >>"$work/app.log" 2>&1 || fail "the release's migrations did not run on the restored database"

cd "$work/app"
setsid "${run_env[@]}" PORT="$RESTORE_DRILL_PORT" "$work/app/node_modules/.bin/next" start "$work/app" \
  -H 127.0.0.1 -p "$RESTORE_DRILL_PORT" </dev/null >>"$work/app.log" 2>&1 &
app_pid=$!
cd /

# ---- 4. The checks. ----

check_status=0
check_out=$("$node" "$CODE_DIR/ops/restore-drill-check.mjs" "http://127.0.0.1:$RESTORE_DRILL_PORT" "$build_id" \
  "$work/backup/media" </dev/null 2>/dev/null) || check_status=$?
# Only the check's own line: fixed words and numbers.
check_line=$(grep -E '^restore drill check(s passed| failed): [0-9A-Za-z ,;()-]+$' <<<"$check_out" | tail -n 1 || true)
[ "$check_status" = 0 ] || fail "${check_line#restore drill check failed: }"
[ -n "$check_line" ] || fail "the checks gave no result"

# ---- 5. Stop, record, report. ----

stop_app
offsite_file=$(sed -n 's/^file=//p' "$OFFSITE_STATUS" 2>/dev/null | tail -n 1 || true)
case "$offsite_file" in
  "") offsite="no off-site copy is recorded yet" ;;
  "$archive_name".*) offsite="the newest off-site copy in Google Drive was sealed from this same archive" ;;
  *) offsite="the newest off-site copy in Google Drive was sealed from an earlier archive" ;;
esac
settings=$([ "$has_env" = yes ] && echo "the archive holds the settings file" || echo "WARNING: the archive has no settings file")
detail="restored and served in $(($(date -u +%s) - start_s)) s from production's current release; ${check_line#restore drill checks passed: }; $settings; $offsite"
write_status ok "$detail"
report "restore drill ok ($archive_name): $detail"
