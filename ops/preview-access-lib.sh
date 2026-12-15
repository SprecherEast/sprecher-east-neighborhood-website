# shellcheck shell=bash
# Helpers shared by the scripts of the restricted preview account (#1345): the forced-command wrapper
# (preview-wrapper.sh), the Caddy script it reaches through sudo (preview-caddy.sh) and the installer.
# Sourced, not run. The first two run from PREVIEW_ACCESS_DIR, a root-owned copy made from main, and
# take their input from an SSH client that holds an unreviewed pull request's power: every value is
# checked here before it reaches a path, a command or a file, and nothing is passed to a shell.

# What a refused request prints: a fixed text, never the request itself, because the deploy log is
# public and a pull request's text could carry workflow commands.
refuse() { # <fixed reason>
  echo "::error title=Preview access::refused: $1"
  exit 2
}

# Root's user id; a test run by someone else sets its own.
ROOT_UID="${PREVIEW_ACCESS_ROOT_UID:-0}"

# True when <bytes> more in <folder>'s filesystem still leaves production's floor of free space (PREVIEW_FREE_FLOOR_KB,
# environment.sh: the number the production deploy's preflight requires). The one definition of that rule (#1076, #1397).
enough_disk() { # <folder> <bytes about to be written>
  local free_kb
  free_kb=$(df -Pk "$1" | awk 'NR == 2 { print $4 }')
  [[ "$free_kb" =~ ^[0-9]+$ ]] || return 1
  [ $((free_kb - ($2 + 1023) / 1024)) -gt "$PREVIEW_FREE_FLOOR_KB" ]
}

# True when <path> is root's and nobody else can write it (not group, not others): the one definition of "root's,
# and only root can change it", used by the installer, the host guards and the root scripts.
root_only_writable() { # <path>
  local owner mode
  read -r owner mode <<<"$(stat -c '%u %a' -- "$1")" || return 1
  [ "$owner" = "$ROOT_UID" ] && (((8#$mode & 8#022) == 0))
}

# True for a program root may run on a caller's say-so: the file, where a link leads, and the folders holding
# either are root's and only root can write them.
trusted_tool() { # <path>
  local real part
  real=$(readlink -f -- "$1") || return 1
  [ -f "$real" ] && [ -x "$real" ] || return 1
  for part in "$real" "$(dirname "$real")" "$(dirname "$1")"; do
    root_only_writable "$part" || return 1
  done
}

# Prints the first node found in <colon-separated folders> or /usr/bin that passes trusted_tool, the same lookup
# for the installer and the root step, so a node the root step would refuse is caught when it is installed.
trusted_node() { # <colon-separated folders>
  local dirs dir
  IFS=: read -ra dirs <<<"$1"
  for dir in "${dirs[@]}" /usr/bin; do
    if [ -n "$dir" ] && trusted_tool "$dir/node"; then
      printf '%s' "$dir/node"
      return 0
    fi
  done
  return 1
}

# A root script trusts nothing from its caller's environment. sudo resets it (the rule says so); when run as root
# and one of these names is set anyway, stop rather than act on it.
refuse_environment_as_root() { # <names of variables that could redirect the script>
  [ "$(id -u)" = 0 ] || return 0
  local name
  for name in "$@"; do
    [ -z "${!name+x}" ] || refuse "the environment sets $name"
  done
}

# Loads environment.sh in its production form, which defines the patterns and defaults the checks
# below use. A script that acts on one preview calls use_preview next, which switches to that
# preview's names (folder, PM2 process, port, address, Caddy block), all derived from its number.
reset_environment() { # <the ops folder>
  # shellcheck source=environment.sh
  . "$1/environment.sh"
}

valid_preview_number() { [[ "${1-}" =~ $PREVIEW_NUMBER_PATTERN ]]; }
valid_commit() { [[ "${1-}" =~ $PREVIEW_COMMIT_PATTERN ]]; }

# Switches to the environment of one preview, after the number has been checked.
use_preview() { # <number> <the ops folder>
  valid_preview_number "$1" || refuse "not a pull request number"
  PREVIEW_NUMBER="$1"
  # shellcheck source=environment.sh
  . "$2/environment.sh"
}

# True when every symbolic link under <folder> resolves inside it. An unpacked release that links
# elsewhere (an absolute link to production's folder, or enough `..`) is never run.
links_stay_inside() { # <folder>
  local root resolved
  root=$(realpath -- "$1") || return 1
  while IFS= read -r -d '' resolved; do
    case "$resolved" in "$root"/*) ;; *) return 1 ;; esac
  done < <(find "$1" -type l -print0 | xargs -0 -r realpath -m -z --)
}

# Prints what an archive unpacks to: the sizes of every member in its listing, added up (#1346). GNU tar
# can't cap the unpacked size itself, and the sizes in the headers are what it writes. The listing uses
# numeric owners, so an owner name with a space can't shift the size field. A size can be claimed without
# data (a PAX sparse member lists its real size, up to 2^63), and shell arithmetic wraps around at 2^63, so
# a size with more digits than the limit is refused at once and the running total is checked against the
# limit after every member, so the sum stays far below 2^63. Returns 1, printing nothing, when
# the archive can't be listed, has no members or a line isn't a plain member line (a name with a newline
# makes one that isn't), and 2 when it is over the limit: an archive that can't be measured, or is too big,
# is never unpacked.
unpacked_bytes() { # <archive> <limit in bytes>
  local listing line size total=0 pattern
  pattern='^[-dlhbcps][-rwxsStT]{9}[+.]? [0-9]+/[0-9]+ +([0-9]+)(,[0-9]+)? '
  listing=$(tar --numeric-owner -tvzf "$1" 2>/dev/null) || return 1
  while IFS= read -r line; do
    [[ "$line" =~ $pattern ]] || return 1
    size=${BASH_REMATCH[1]}
    [ "${#size}" -le "${#2}" ] || return 2
    total=$((total + 10#$size))
    [ "$total" -le "$2" ] || return 2
  done <<<"$listing"
  echo "$total"
}

# One time limit for a run of several steps (preview-copy.sh, restore-drill.sh): start_deadline <seconds> once, then
# give each step `timeout "$(time_left)"`, what is left of it (at least a second).
start_deadline() { DEADLINE=$((SECONDS + $1)); }
time_left() {
  local left=$((DEADLINE - SECONDS))
  echo $((left > 0 ? left : 1))
}

# Production's current release (main's reviewed code): the folder `current` leads to, inside the releases folder.
# Prints it. Returns 1 when there is no `current` link, 2 when it leads anywhere else.
production_release() { # <production folder>
  local release
  [ -L "$1/current" ] || return 1
  release=$(readlink -f -- "$1/current") || return 2
  case "$release" in
    "$(realpath -m -- "$1")/releases/"?*) printf '%s\n' "$release" ;;
    *) return 2 ;;
  esac
}

# The newest daily backup, the one lookup for the root step that fills a preview from it (preview-copy.sh, #1987) and
# the restore drill (restore-drill.sh, #1984). Prints the newest archive in <daily folder> named as ops/backup.sh names
# it (BACKUP_ARCHIVE_PATTERN, environment.sh), or nothing when the folder is missing or holds no backup files. Returns
# 3 when the folder is not root's alone (or is a link), 4 when it holds backup files none of which has that name, and 5
# when the newest is not a plain file only root can change: a backup that can't be trusted, or a name that no longer
# matches, is never passed over in silence.
newest_daily_archive() { # <daily folder>
  local daily="$1" candidate archive="" seen=no
  [ -e "$daily" ] || [ -L "$daily" ] || return 0
  [ -d "$daily" ] && [ ! -L "$daily" ] && root_only_writable "$daily" || return 3
  while IFS= read -r -d '' candidate; do
    seen=yes
    if [[ "${candidate##*/}" =~ $BACKUP_ARCHIVE_PATTERN ]]; then archive="$candidate"; fi
  done < <(find "$daily" -mindepth 1 -maxdepth 1 -name 'sprecher-east-*.tar.gz' -print0 | sort -z)
  [ "$seen" = yes ] || return 0
  [ -n "$archive" ] || return 4
  [ -f "$archive" ] && [ ! -L "$archive" ] && root_only_writable "$archive" || return 5
  printf '%s\n' "$archive"
}

# What a daily backup unpacks to, in bytes, measured within <seconds> by unpacked_bytes in a bash of its own, in
# privileged mode with an empty environment. Returns non-zero, printing nothing, when it can't be measured in time or
# is over <limit in bytes>.
measure_backup() { # <the ops folder> <archive> <limit in bytes> <seconds>
  timeout -k 10 "$4" env -i PATH="$SECURE_PATH" LC_ALL=C /bin/bash -p -c \
    '. "$1/preview-access-lib.sh" && unpacked_bytes "$2" "$3"' _ "$1" "$2" "$3"
}

# Unpacks a daily backup into <folder> without its settings file, which stays packed, as files the caller owns (#1987,
# #1984). Then: the database must be a plain file and not a link (GNU tar makes a link member last, and a `payload.db`
# link could lead to production's database); in the media folder, anything that is not a plain file or folder (a link)
# is removed and never followed; and a media file with a second name (a hard link, to the database or anything else)
# is removed while the database still holds its own name. Returns 1 when it can't be unpacked within <seconds>, 2 when
# there is no database (or it is a link), 3 when the media is there but is not a folder.
unpack_backup() { # <archive> <folder> <seconds>
  local media="$2/media"
  timeout -k 10 "$3" tar -xzf "$1" -C "$2" --no-same-owner --no-same-permissions \
    --exclude=env.local --exclude=./env.local </dev/null >/dev/null 2>&1 || return 1
  [ -f "$2/payload.db" ] && [ ! -L "$2/payload.db" ] || return 2
  if [ -e "$media" ] || [ -L "$media" ]; then
    [ -d "$media" ] && [ ! -L "$media" ] || return 3
    find "$media" -mindepth 1 ! -type f ! -type d -delete && find "$media" -type f -links +1 -delete || return 3
  fi
}
