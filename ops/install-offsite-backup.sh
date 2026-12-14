#!/usr/bin/env bash
# Installs (or refreshes) the weekly off-site backup job on the server (#1332, ops/offsite-backup.md). Run by the
# deploy, as root, once the new release is live. Safe to run again and again: each step changes something only when
# it differs. It never fails the deploy: a problem is a WARNING annotation on the run, with the reason, and the exit
# status is 0 (a failed or stale backup must not stall merges; the alert that reaches the owner is the hourly watch
# of #1577, which reads the summary step 6 writes).
#
# Usage: bash ops/install-offsite-backup.sh [--config-stdin]
#   --config-stdin  the Drive credential (an rclone config section) arrives on stdin, from the GitHub
#                   Actions secret OFFSITE_BACKUP_RCLONE_CONF in the `production` environment, never in an
#                   argument or a log. An empty secret removes the stored credential and the weekly job: that is
#                   how the owner undoes it without a shell.
#
# The job needs three things, and until all three exist nothing is installed and nothing is uploaded: the owner's
# public key in the release (ops/offsite-backup-cert.pem), the credential, and rclone. With any piece missing the
# script says which one in a notice. Nothing is created on the server before the key and a credential both exist.
#   1. check the public key (offsite-lib.sh): one RSA certificate, no private key
#   2. check the credential and write it, from the checked values (offsite-lib.sh), to a root-only STAGING file in a
#      root-only folder (removed whatever happens). The stored credential is not touched yet
#   3. install rclone from the pinned package, after checking its SHA-256 (a version already there is kept)
#   4. try the staged credential once with a small made-up file (offsite-backup.sh test), for each new credential or
#      key; the test also asks Google what scope the sign-in was granted and accepts only drive.file. Only a credential
#      that passes is renamed into place. One that Google says has the wrong scope is deleted. Any other failure keeps
#      the stored credential and the installed job as they were (a Drive outage must not stop the backups) and the new
#      one is tried again on the next deploy; the deploy warns with the reason every time until it passes
#   5. install the weekly job in /etc/cron.d (rewritten only when it would change), and only after the first try has
#      passed, so a credential that fails is never scheduled
#   6. run the check (offsite-backup.sh check, through offsite-health.sh): the newest copy in Drive is recent and the
#      last run went well; the result is written to the public summary the hourly watch reads (#1577)
# Roll back: ops/offsite-backup.md, "Changes to the server and how to undo them".
set -Eeuo pipefail

. "$(dirname "$0")/lib.sh"
. "$(dirname "$0")/offsite-lib.sh"
offsite_clear_rclone_environment # the remote is the credential file's, never an RCLONE_* setting's

ROOT_UID="${OFFSITE_ROOT_UID:-0}" # a test runs as someone else. A deploy account that is not root would need sudo here (#1306)
BACKUP_SCRIPT="$APP_DIR/current/ops/offsite-backup.sh"
HEALTH_SCRIPT="$APP_DIR/current/ops/offsite-health.sh" # the check, written to the public summary (#1577)
umask 077

tmp=""
staging="" # the new credential, until it has passed its first try
download=""
cleanup() {
  [ -z "$tmp" ] || rm -f "$tmp"
  [ -z "$staging" ] || rm -f "$staging"
  [ -z "$download" ] || rm -rf "$download"
}
trap cleanup EXIT
trap 'exit 143' TERM HUP INT # a killed run leaves no copy of the credential behind: the EXIT trap removes it

# A problem: a warning with the reason, and the deploy goes on.
give_up() { # <message>
  report "WARNING: off-site backup: $*"
  exit 0
}
on_unexpected_error() {
  [ "$BASH_SUBSHELL" -eq 0 ] || return 0
  trap - ERR
  give_up "the install stopped unexpectedly at line $1 of install-offsite-backup.sh; it is tried again on the next deploy"
}
trap 'on_unexpected_error $LINENO' ERR

config_stdin=""
have_stdin=no
if [ "${1:-}" = --config-stdin ]; then
  have_stdin=yes
  IFS= read -r -d '' config_stdin || true
fi

[ "$(id -u)" = "$ROOT_UID" ] || give_up "this must run as root; nothing was changed"

# Takes the weekly job away: with the key or the credential gone, nothing may keep running.
remove_job() { rm -f "$OFFSITE_CRON_FILE"; }

# Not set up (no key or no credential): no job, a notice, and the public summary says so, so the hourly watch (#1577)
# names the real cause instead of a check that stopped.
not_set_up() { # <notice>
  remove_job
  report "$1"
  bash "$HEALTH_SCRIPT" not-set-up || true
  exit 0
}

# --- 1. the public key
if ! offsite_cert_present "$OFFSITE_CERT"; then
  not_set_up "off-site backup is not set up: ops/offsite-backup-cert.pem (the owner's public key) is not in the repository yet"
fi
if problem=$(offsite_cert_problem "$OFFSITE_CERT"); then :; else
  remove_job
  bash "$HEALTH_SCRIPT" failed || true # the hourly watch alerts within the hour, not once the summary is stale (#1577)
  give_up "$problem; the weekly job was taken away"
fi

# A staging file an earlier run left behind (a run killed mid-try cannot clean up after itself) is removed first.
[ ! -d "$OFFSITE_DIR" ] || find "$OFFSITE_DIR" -maxdepth 1 -name '.offsite-rclone.*' -type f -delete

# --- 2. the credential. An empty secret means "none": the stored one and the job go. A new one goes to a staging file.
candidate=""
if [ "$have_stdin" = yes ] && [ -z "${config_stdin//[[:space:]]/}" ]; then
  if [ -f "$OFFSITE_RCLONE_CONF" ]; then
    rm -f "$OFFSITE_RCLONE_CONF" "$OFFSITE_TRIED_MARK"
    remove_job
    report "off-site backup: the secret is empty, so the stored Drive credential and the weekly job were removed (the copies in Drive stay)"
  fi
elif [ -n "$config_stdin" ]; then
  if offsite_conf_normalize "$config_stdin"; then :; else
    give_up "$OFFSITE_CONF_PROBLEM; it was not stored"
  fi
  mkdir -p "$OFFSITE_DIR"
  chmod 700 "$OFFSITE_DIR"
  staging=$(mktemp "$OFFSITE_DIR/.offsite-rclone.XXXXXX")
  printf '%s' "$OFFSITE_CONF_CANONICAL" >"$staging"
  chmod 600 "$staging"
fi
# The credential to try: the new one in its staging file, or the one already stored. Nothing replaces the stored
# credential until the new one has passed (step 4).
if [ -n "$staging" ]; then
  candidate="$staging"
elif [ -f "$OFFSITE_RCLONE_CONF" ]; then
  candidate="$OFFSITE_RCLONE_CONF"
else
  not_set_up "off-site backup is not set up: the Drive credential (the OFFSITE_BACKUP_RCLONE_CONF secret) has not been set yet"
fi

# --- 3. rclone, pinned and checked
installed_version() { "$RCLONE" version 2>/dev/null | sed -n '1s/^rclone v//p'; }
if [ "$(installed_version)" != "$OFFSITE_RCLONE_VERSION" ]; then
  arch=$(dpkg --print-architecture 2>/dev/null || echo unknown)
  case "$arch" in
    amd64) want_sha="$OFFSITE_RCLONE_SHA256_AMD64" ;;
    arm64) want_sha="$OFFSITE_RCLONE_SHA256_ARM64" ;;
    *) give_up "no pinned rclone package for this server's architecture ($arch)" ;;
  esac
  package="rclone-v$OFFSITE_RCLONE_VERSION-linux-$arch.deb"
  download=$(mktemp -d)
  curl -q -fsSL --proto '=https' --tlsv1.2 --max-time "$OFFSITE_DOWNLOAD_SECONDS" -o "$download/$package" "$OFFSITE_RCLONE_URL/v$OFFSITE_RCLONE_VERSION/$package" ||
    give_up "downloading $package failed; nothing was installed"
  got_sha=$(sha256sum "$download/$package" | cut -d' ' -f1)
  [ "$got_sha" = "$want_sha" ] || give_up "$package does not match its pinned SHA-256; nothing was installed"
  dpkg -i "$download/$package" >/dev/null 2>&1 || give_up "installing $package failed"
  [ "$(installed_version)" = "$OFFSITE_RCLONE_VERSION" ] || give_up "rclone $OFFSITE_RCLONE_VERSION is not what runs after the install"
  report "off-site backup: rclone $OFFSITE_RCLONE_VERSION installed (SHA-256 checked)"
fi

[ -f "$BACKUP_SCRIPT" ] || give_up "$BACKUP_SCRIPT not found, so nothing was tried or installed"
# The job's log holds rclone's own messages, so it is root-only from the start, whoever would have made it first.
[ -e "$OFFSITE_LOG" ] || install -m 600 /dev/null "$OFFSITE_LOG"
chmod 600 "$OFFSITE_LOG"

# --- 4. try this credential and key once, with a small made-up file, so a wrong credential shows on this deploy. A new
# credential is tried from its staging file and renamed over the stored one only when it passes. The fingerprint holds
# what makes the credential and the key what they are, not the access token rclone refreshes (and rewrites into the
# file) in every run, so a weekly run does not make the next deploy try again.
fingerprint=$(
  {
    grep -E '^(client_id|client_secret)[[:space:]]*=' "$candidate" || true
    grep -o '"refresh_token"[[:space:]]*:[[:space:]]*"[^"]*"' "$candidate" || true
    cat "$OFFSITE_CERT"
  } | sha256sum | cut -d' ' -f1
)
promote() { # the staged credential replaces the stored one (one rename, same folder)
  [ -z "$staging" ] || mv -f "$staging" "$OFFSITE_RCLONE_CONF"
  staging=""
}
if [ "$(cat "$OFFSITE_TRIED_MARK" 2>/dev/null || true)" = "$fingerprint" ]; then
  promote
else
  try_status=0
  OFFSITE_RCLONE_CONF="$candidate" timeout "$OFFSITE_TEST_TOTAL_SECONDS" bash "$BACKUP_SCRIPT" test || try_status=$?
  if [ "$try_status" = 0 ]; then
    promote
    printf '%s\n' "$fingerprint" >"$OFFSITE_TRIED_MARK"
  elif [ "$try_status" = "$OFFSITE_EXIT_SCOPE" ]; then
    # Google says this credential can see more than the job's own files: it is never kept.
    if [ -n "$staging" ] && [ -f "$OFFSITE_RCLONE_CONF" ]; then
      give_up "the new credential was refused (the scope above); it was not stored, and the stored credential and the weekly job stay as they were"
    elif [ -n "$staging" ]; then
      bash "$HEALTH_SCRIPT" failed || true # a secret was set and refused: the watch says so (#1577)
      give_up "the new credential was refused (the scope above); nothing was stored and no weekly job is installed"
    fi
    rm -f "$OFFSITE_RCLONE_CONF" "$OFFSITE_TRIED_MARK"
    remove_job
    bash "$HEALTH_SCRIPT" failed || true # the job is gone: the watch alerts at once, not once the summary is stale
    give_up "the stored credential was refused (the scope above); it and the weekly job were removed"
  elif [ -n "$staging" ]; then
    # staging is removed when this run ends (the cleanup); the secret brings the credential again at the next deploy.
    # With no stored credential, nothing keeps the summary true, so it says failed (#1577).
    [ -f "$OFFSITE_RCLONE_CONF" ] || bash "$HEALTH_SCRIPT" failed || true
    give_up "the new credential did not pass the first try; nothing was changed (a stored credential and the weekly job stay as they were, and none is installed otherwise); it is tried again on the next deploy"
  else
    [ -f "$OFFSITE_CRON_FILE" ] || bash "$HEALTH_SCRIPT" failed || true # no job yet to keep the summary true (#1577)
    give_up "the credential or the public key did not pass the first try; a weekly job already installed stays as it was, and none is installed until it does; it is tried again on the next deploy"
  fi
fi

# --- 5. the weekly job: Sunday 09:30 UTC, after the daily backup of 08:15 and the Umami dump. Only after the first try passed.
# Right after it, and every 6 hours, the check refreshes the public summary (offsite-health.sh), so the hourly watch
# (#1577) learns of a failed run at once, a passing Drive error clears within 6 hours, and a server whose jobs stopped
# shows within MAX_AGE_HOURS (.github/scripts/backup-watch.mjs; a test ties the two).
cron_text=$(
  cat <<EOF
# Weekly off-site backup of the Sprecher East site (#1332): the newest daily archive, sealed to the owner's public key, to Google Drive.
# Managed by ops/install-offsite-backup.sh in the website repo; changes here are overwritten on deploy.
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
30 9 * * 0 root umask 077; bash $BACKUP_SCRIPT run >> $OFFSITE_LOG 2>&1; bash $HEALTH_SCRIPT >> $OFFSITE_LOG 2>&1
15 */6 * * * root umask 077; bash $HEALTH_SCRIPT >> $OFFSITE_LOG 2>&1
EOF
)
if [ ! -f "$OFFSITE_CRON_FILE" ] || [ "$(cat "$OFFSITE_CRON_FILE")" != "$cron_text" ]; then
  tmp=$(mktemp)
  printf '%s\n' "$cron_text" >"$tmp"
  install -m 644 "$tmp" "$OFFSITE_CRON_FILE"
  rm -f "$tmp"
  tmp=""
  report "off-site backup: weekly job installed (Sunday 09:30 UTC), with a check every 6 hours"
fi

# --- 6. the signal: every deploy shows the state of the copies in Drive. A copy older than the limit, or a weekly run
# that failed, is a warning with the reason (the check prints it); the deploy stays green. The same check refreshes the
# public summary the hourly watch reads (#1577); offsite-health.sh bounds it by OFFSITE_CHECK_TOTAL_SECONDS.
bash "$HEALTH_SCRIPT" || true
report "off-site backup job in place (weekly, newest $OFFSITE_KEEP copies kept)"
