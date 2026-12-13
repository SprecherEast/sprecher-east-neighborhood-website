# shellcheck shell=bash
# The environment the ops scripts act on (#1073): production, or one pull request preview named by
# its number in PREVIEW_NUMBER. Sourced by lib.sh. The deploy workflow also sends this file ahead of
# lib.sh to `bash -s` over SSH, where nothing can be sourced, so it must stand alone.
#
# Every value that differs between environments is defined here once, and the scripts read it from
# here; none of them writes a folder, process name, port or address of its own. With no
# PREVIEW_NUMBER every value is production's, as before previews existed. A preview takes nothing
# from a caller's APP_DIR, APP_NAME, APP_PORT, SITE_URL or CADDY_SITE_FILE: all of it derives from
# the number, so a preview can never be pointed at production's folder, process or address.
# shellcheck disable=SC2034 # the scripts that source this file use what it sets

ENVIRONMENT_LOADED=yes

# Production's folder, and the folder one folder per preview sits in. Outside production's folder.
PRODUCTION_DIR=/var/www/sprecher-east
PREVIEW_ROOT="${PREVIEW_ROOT:-/var/www/sprecher-east-previews}"
PREVIEW_DOMAIN="${PREVIEW_DOMAIN:-dev.sprechereast.com}" # a preview is pr-<number>.<this>
# The folder of per-preview Caddy site blocks the Caddyfile imports (#1072, ops/previews.md).
PREVIEW_CADDY_DIR="${PREVIEW_CADDY_DIR:-/etc/caddy/previews}"
# The loopback ports previews listen on: one range that excludes production's (3000) and Umami's
# (3100, UMAMI_PORT in umami-lib.sh). The deploy workflow's port check reads these two values too.
PREVIEW_PORT_MIN="${PREVIEW_PORT_MIN:-3200}"
PREVIEW_PORT_MAX="${PREVIEW_PORT_MAX:-3999}"
# What a preview's settings use in place of real third-party keys (#1344): Cloudflare's published
# always-pass Turnstile test keys (https://developers.cloudflare.com/turnstile/troubleshooting/testing/).
# The build for a preview uses the site key; ops/preview-settings.sh writes both.
PREVIEW_TURNSTILE_SITE_KEY="1x00000000000000000000AA"
PREVIEW_TURNSTILE_SECRET_KEY="1x0000000000000000000000000000000AA"
# The roles that get a test account in a preview, in the order they are made (admin first: the first account
# on an empty database becomes an admin). `agent` has no password sign-in, so it has none. Defined here for
# ops/preview-accounts.sh, and kept equal to PREVIEW_ACCOUNT_ROLES in src/endpoints/seed/preview-accounts.ts by
# a test (#1393). Never taken from the caller.
PREVIEW_ACCOUNT_ROLES="admin editor resident guest"
# The restricted account previews run under and deploy through (#1345, ops/previews.md). Its home is
# root-owned, so a preview app running as it can't add a key or replace the forced command. The
# production deploy copies the scripts the account may run to PREVIEW_ACCESS_DIR, root-owned, from
# main (ops/install-preview-access.sh); a preview deploy never writes there.
PREVIEW_USER="${PREVIEW_USER:-sprecher-preview}"
PREVIEW_HOME="${PREVIEW_HOME:-/home/sprecher-preview}"
PREVIEW_ACCESS_DIR="${PREVIEW_ACCESS_DIR:-/usr/local/lib/sprecher-east-preview}"
PREVIEW_UPLOAD_MAX_BYTES="${PREVIEW_UPLOAD_MAX_BYTES:-1073741824}" # the most one release archive may hold
# The most previews that may exist at once (folders, and Caddy blocks): the cap, defined here and nowhere
# else (#1076). The preview workflow reads it from this file, the wrapper and the Caddy script enforce it on
# the server. It is also bounded by the certificate budget: each block orders a certificate from a weekly
# budget production shares (ops/previews.md, "Certificate budget"). Two, as measured on the server
# with previews running (ops/previews.md, "The cap"); change it in this one line.
PREVIEW_MAX_COUNT="${PREVIEW_MAX_COUNT:-2}"
# The free disk space a preview may never take the server below, in KiB: production's own floor. The production
# deploy's preflight refuses to start with less than this (a test keeps this equal to the number in
# .github/workflows/deploy.yml), so a preview that left less would stop the next production deploy.
PREVIEW_FREE_FLOOR_KB="${PREVIEW_FREE_FLOOR_KB:-3145728}"
# A preview that nobody has deployed for this many days is removed by the nightly sweep (#1076); the next push
# or a re-run of its deploy brings it back (the certificate is kept, so that is not a new order).
PREVIEW_IDLE_DAYS="${PREVIEW_IDLE_DAYS:-7}"
# How long a preview's health check waits for the app to answer through Caddy (production's is 90 s): its first
# deploy also waits for Caddy to order the preview's certificate (#1075).
PREVIEW_UP_SECONDS="${PREVIEW_UP_SECONDS:-180}"
# What a pull request number and a commit look like. Every script that takes one from outside checks it
# against these (preview-access-lib.sh), so a hostile value never reaches a path, a command or a file.
PREVIEW_NUMBER_PATTERN='^[1-9][0-9]{0,5}$'
# The PATH the root script (preview-caddy.sh) runs with, and the `secure_path` of its sudo rule. The script
# writes the same value as a literal, before anything runs (a test keeps the two equal).
ROOT_SECURE_PATH="${ROOT_SECURE_PATH:-/usr/sbin:/usr/bin:/sbin:/bin}"
PREVIEW_COMMIT_PATTERN='^[0-9a-f]{40}$'
# Where the root step of a preview's content copy (ops/preview-copy.sh, #1397) keeps its snapshot while it runs:
# a root-only folder the installer makes (mode 700), which the preview account can't enter. The snapshot is
# deleted when the step ends. The most the export's file may be, in bytes, is the step's own limit.
PREVIEW_COPY_TMP="${PREVIEW_COPY_TMP:-/var/lib/sprecher-east-preview-copy}"
PREVIEW_COPY_MAX_BYTES="${PREVIEW_COPY_MAX_BYTES:-134217728}"
# How long the export may run, in seconds: the root step holds the Caddy lock that production's own scripts wait
# for (300 s), so it must end well inside that.
PREVIEW_COPY_SECONDS="${PREVIEW_COPY_SECONDS:-240}"
# The most a release archive may unpack to, added up from the sizes its listing gives (#1346). The
# upload limit above bounds only the compressed size, and a 1 GiB .tar.gz can unpack to many times that.
PREVIEW_UNPACK_MAX_BYTES="${PREVIEW_UNPACK_MAX_BYTES:-3221225472}"
# Production's private places and Caddy's admin port: what the preview account must not reach (#1346,
# ops/preview-isolation-check.sh proves it after every preview deploy; ops/preview-host-guards.sh makes it so).
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/sprecher-east}"
# The name ops/backup.sh gives an archive (sprecher-east-<UTC date>T<hhmm>Z.tar.gz): the one pattern the server's
# readers of $BACKUP_ROOT use (ops/preview-copy.sh). offsite-lib.sh's sealed name adds `.cms`; a test keeps the three in
# step.
BACKUP_ARCHIVE_PATTERN='^sprecher-east-[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{4}Z\.tar\.gz$'
# The most a daily backup may unpack to (preview-copy.sh, restore-drill.sh): an archive over it is never unpacked.
BACKUP_MAX_UNPACKED_BYTES=$((16 * 1024 * 1024 * 1024))
# The off-site backup's files (#1332, ops/offsite-backup.md): root-only, outside the app's folders. The folder holds the
# Drive credential, so the preview isolation check proves a preview account can neither enter it nor read its log.
OFFSITE_DIR="${OFFSITE_DIR:-/etc/sprecher-east}"
OFFSITE_RCLONE_CONF="${OFFSITE_RCLONE_CONF:-$OFFSITE_DIR/offsite-rclone.conf}"
OFFSITE_TRIED_MARK="${OFFSITE_TRIED_MARK:-$OFFSITE_DIR/offsite-tried}" # fingerprint of the credential and key last tried
OFFSITE_LOG="${OFFSITE_LOG:-/var/log/sprecher-east-offsite-backup.log}"
OFFSITE_CRON_FILE="${OFFSITE_CRON_FILE:-/etc/cron.d/sprecher-east-offsite-backup}"
OFFSITE_STATUS="${OFFSITE_STATUS:-$BACKUP_ROOT/offsite-status}" # how the last run went, for `check`
OFFSITE_LOCK="${OFFSITE_LOCK:-$BACKUP_ROOT/.offsite.lock}"
OFFSITE_SHA_LIST="${OFFSITE_SHA_LIST:-$BACKUP_ROOT/offsite-sha256}" # the SHA-256 of each sealed copy in Drive, "<hash>  <name>"
# The restore drill (#1984, ops/restore-drill.sh): a root-only scratch folder the newest daily archive is unpacked into
# and run from, deleted after every run; the loopback port the scratch copy of the site listens on (outside the preview
# range, never production's or Umami's); how the last drill went; its weekly log; how old a result may be before a deploy
# warns; the memory a drill needs free before it starts a second copy of the app, and the most that copy's heap may
# take; how long the scratch app gets to answer with its build; and one time limit for a whole run, below the deploy
# step's (deploy.yml), so a slow drill ends itself and cleans up before the step is cut.
RESTORE_DRILL_DIR="${RESTORE_DRILL_DIR:-/var/lib/sprecher-east-restore-drill}"
RESTORE_DRILL_PORT="${RESTORE_DRILL_PORT:-3150}"
RESTORE_DRILL_STATUS="${RESTORE_DRILL_STATUS:-$BACKUP_ROOT/restore-drill-status}"
RESTORE_DRILL_LOG="${RESTORE_DRILL_LOG:-/var/log/sprecher-east-restore-drill.log}"
RESTORE_DRILL_MAX_AGE_DAYS="${RESTORE_DRILL_MAX_AGE_DAYS:-14}"
RESTORE_DRILL_MIN_MEM_KB="${RESTORE_DRILL_MIN_MEM_KB:-786432}"
RESTORE_DRILL_HEAP_MB="${RESTORE_DRILL_HEAP_MB:-512}"
RESTORE_DRILL_UP_SECONDS="${RESTORE_DRILL_UP_SECONDS:-120}"
RESTORE_DRILL_SECONDS="${RESTORE_DRILL_SECONDS:-480}"
# The public summary of the off-site backup's health (#1577, ops/offsite-health.sh): the state and when it was checked,
# nothing else. The site answers it at /api/status/backup, so the path is also in that route's code (a test ties them).
OFFSITE_PUBLIC_STATUS="${OFFSITE_PUBLIC_STATUS:-/var/lib/sprecher-east-status/offsite-backup.json}"
PRODUCTION_PM2_HOME="${PRODUCTION_PM2_HOME:-/root/.pm2}" # production's PM2 state
# Where PM2 writes production's logs (sprecher-east-out.log and -error.log). ecosystem.config.cjs falls
# back to the same folder when PM2_LOG_DIR is not set, and a test ties the two. A preview's logs go in its
# own folder instead, so production's can be closed to the preview account.
PRODUCTION_PM2_LOG_DIR="${PRODUCTION_PM2_LOG_DIR:-/var/log/pm2}"
CADDY_STORAGE_DIR="${CADDY_STORAGE_DIR:-/var/lib/caddy}" # Caddy's data: certificates and their private keys
CADDY_ADMIN_PORT="${CADDY_ADMIN_PORT:-2019}"             # Caddy's admin endpoint, on localhost
# How long, in seconds, the site gets to answer through Caddy after a start or a switch, and after a Caddy
# change (one definition for every script that waits; the tests shorten them).
SITE_UP_WAIT="${UP_WAIT:-90}"
SITE_UP_WAIT_AFTER="${UP_WAIT_AFTER:-20}"
# Ports no preview may take: production's app and Umami (a test ties both to their own files), and the restore drill's
# scratch app.
RESERVED_PORTS="3000 3100 $RESTORE_DRILL_PORT"

# The developer site (#1459, ops/developer-site.sh): the showcase and an index page, static files that Caddy
# serves at the name every preview address hangs from (dev.sprechereast.com). Its folder is a sibling of
# production's and the previews', never inside either; its Caddy block is one more file in the previews'
# folder, named so that the preview scripts (which count and list `pr-*.caddy`) never see it.
DEVELOPER_ROOT="${DEVELOPER_ROOT:-/var/www/sprecher-east-developer}"
DEVELOPER_HOST="$PREVIEW_DOMAIN"
DEVELOPER_CADDY_FILE="${PREVIEW_CADDY_DIR%/}/developer.caddy" # never taken from the caller: only this file, in this folder
DEVELOPER_KEEP_RELEASES="${DEVELOPER_KEEP_RELEASES:-2}"
DEVELOPER_MAX_BYTES="${DEVELOPER_MAX_BYTES:-104857600}" # the most the served folder may hold (the showcase is about 15 MB)
# How long the address gets to answer after the script loads its block for the first time (Caddy orders the
# certificate then), and when only the files changed.
DEVELOPER_UP_SECONDS_NEW="${DEVELOPER_UP_SECONDS_NEW:-120}"
DEVELOPER_UP_SECONDS="${DEVELOPER_UP_SECONDS:-20}"
DEVELOPER_LOCK_WAIT="${DEVELOPER_LOCK_WAIT:-30}" # a skip costs nothing, so the script waits less than the 300 s other Caddy scripts do

PREVIEW_NUMBER="${PREVIEW_NUMBER:-}"
if [ -z "$PREVIEW_NUMBER" ]; then
  ENVIRONMENT=production
  APP_DIR="${APP_DIR:-$PRODUCTION_DIR}"
  APP_NAME=sprecher-east # the PM2 process
  APP_PORT="${APP_PORT:-3000}"
  KEEP_RELEASES="${KEEP_RELEASES:-3}"
  CADDY_SITE_FILE="" # lib.sh points it at the Caddyfile, which holds production's site block
  PM2_LOG_DIR="$PRODUCTION_PM2_LOG_DIR"
else
  # A pull request number: no sign, no leading zero, no blanks, at most six digits. The value is
  # never printed: the deploy log is public.
  [[ "$PREVIEW_NUMBER" =~ $PREVIEW_NUMBER_PATTERN ]] || {
    echo "::error title=Server::PREVIEW_NUMBER is not a pull request number"
    exit 1
  }
  # An absolute folder that is neither production's nor inside it, compared after `realpath -m`
  # resolves `//`, `.`, `..` and symlinks (the folder need not exist yet).
  if [[ "$PREVIEW_ROOT" == /* ]]; then
    PREVIEW_ROOT=$(realpath -m -- "$PREVIEW_ROOT")
    production_real=$(realpath -m -- "$PRODUCTION_DIR")
    case "$PREVIEW_ROOT" in
      / | "$production_real" | "$production_real"/*) PREVIEW_ROOT="" ;;
    esac
  fi
  [[ "$PREVIEW_ROOT" == /* ]] || {
    echo "::error title=Server::PREVIEW_ROOT must be a folder outside production's"
    exit 1
  }
  [[ "$PREVIEW_DOMAIN" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] || {
    echo "::error title=Server::PREVIEW_DOMAIN is not a host name"
    exit 1
  }
  [[ "$PREVIEW_MAX_COUNT" =~ ^[1-9][0-9]{0,2}$ ]] || {
    echo "::error title=Server::PREVIEW_MAX_COUNT is not a number from 1 to 999"
    exit 1
  }
  [[ "$PREVIEW_FREE_FLOOR_KB" =~ ^[1-9][0-9]{0,9}$ ]] || {
    echo "::error title=Server::PREVIEW_FREE_FLOOR_KB is not a number of KiB"
    exit 1
  }
  [[ "$PREVIEW_IDLE_DAYS" =~ ^[1-9][0-9]{0,2}$ ]] || {
    echo "::error title=Server::PREVIEW_IDLE_DAYS is not a number of days from 1 to 999"
    exit 1
  }
  # Two ports (no sign, no leading zero, at most 65535), lowest first, with no reserved port between.
  [[ "$PREVIEW_PORT_MIN" =~ ^[1-9][0-9]{0,4}$ && "$PREVIEW_PORT_MAX" =~ ^[1-9][0-9]{0,4}$ ]] &&
    [ "$PREVIEW_PORT_MAX" -le 65535 ] && [ "$PREVIEW_PORT_MIN" -le "$PREVIEW_PORT_MAX" ] || {
    echo "::error title=Server::the preview port range is not two ports, lowest first"
    exit 1
  }
  for reserved in $RESERVED_PORTS; do
    if [ "$reserved" -ge "$PREVIEW_PORT_MIN" ] && [ "$reserved" -le "$PREVIEW_PORT_MAX" ]; then
      echo "::error title=Server::the preview port range includes a port that is not for previews"
      exit 1
    fi
  done
  ENVIRONMENT="preview-$PREVIEW_NUMBER"
  APP_DIR="${PREVIEW_ROOT%/}/pr-$PREVIEW_NUMBER"
  APP_NAME="sprecher-east-pr-$PREVIEW_NUMBER"
  APP_PORT=$((PREVIEW_PORT_MIN + PREVIEW_NUMBER % (PREVIEW_PORT_MAX - PREVIEW_PORT_MIN + 1)))
  KEEP_RELEASES="${KEEP_RELEASES:-2}"
  SITE_URL="https://pr-$PREVIEW_NUMBER.$PREVIEW_DOMAIN" # what the health check asks for
  CADDY_SITE_FILE="${PREVIEW_CADDY_DIR%/}/pr-$PREVIEW_NUMBER.caddy"
  PM2_LOG_DIR="$APP_DIR"
fi

# What step 2 of a deploy links into each release, and what env_value reads.
ENV_FILE="$APP_DIR/.env.local"
DATA_DIR="$APP_DIR/data"
MEDIA_DIR="$APP_DIR/public/media"
# A preview's test-account passwords (#1393): one private file in its own folder, outside data/ and the release.
ACCOUNTS_FILE="$APP_DIR/.preview-accounts"
# A preview's content copy (#1397): the export's file, which the wrapper writes before the deploy and the import
# reads and deletes, and the empty folder the root step fills with links to production's media, which the wrapper
# then moves to MEDIA_DIR. Both sit in the preview's folder, outside data/ and the release.
COPY_FILE="$APP_DIR/.preview-copy.json"
COPY_MEDIA_DIR="$APP_DIR/.copy-media"

# Child scripts (restart-app.sh, rollback.sh) and PM2 (ecosystem.config.cjs) read the same values.
export APP_DIR APP_NAME APP_PORT PM2_LOG_DIR PREVIEW_NUMBER PREVIEW_ROOT PREVIEW_DOMAIN PREVIEW_CADDY_DIR
export PREVIEW_PORT_MIN PREVIEW_PORT_MAX

is_preview() { [ -n "$PREVIEW_NUMBER" ]; }

# True when nothing on this machine listens on the port (on <host>, default 127.0.0.1). A connection that
# is refused means free.
port_is_free() { # <port> [host]
  ! (exec 3<>"/dev/tcp/${2:-127.0.0.1}/$1") 2>/dev/null
}
