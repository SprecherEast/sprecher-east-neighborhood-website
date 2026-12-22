#!/usr/bin/env bash
# Puts the server on the private Tailscale network (the tailnet) as its own `tag:server` node, so deploys reach SSH
# without the public path some GitHub runners cannot use (#2121, #1993; ops/README.md "Deploys over Tailscale"). Run
# by the deploy, as root, after the release is live. Safe to run on every deploy: once the server is on the tailnet it
# only reports that, and the auth key is not needed again. It never fails the deploy: a problem is a WARNING
# annotation with the reason, and the exit status is 0.
#
# Usage: bash ops/install-tailscale.sh [--authkey-stdin]
#   --authkey-stdin  a one-time Tailscale auth key arrives on stdin, from the GitHub Actions secret TS_SERVER_AUTHKEY
#                    in the `production` environment, never in an argument, a file of the workflow or a log. Empty
#                    (the secret unset or deleted): nothing is installed or changed, the step only reports.
#
# With a key and the server not yet on the tailnet:
#   1. checks the system is Ubuntu and reads its release name
#   2. installs Tailscale from Tailscale's official apt repository, unless it is installed already: the repository's
#      signing key is downloaded and installed only when its fingerprint is the one pinned below, and the source line
#      names that key, so apt accepts only packages Tailscale signed
#   3. joins with the key read from a root-only file under /run (memory, never the disk; `--auth-key=file:`), so it is
#      never in a command line either, as `tag:server`, without taking DNS or routes from the tailnet. The file is
#      removed whatever happens
# It changes neither our firewall rules nor sshd: SSH keeps answering on the public address, as before (closing it is
# a later step of #2121). tailscaled itself adds its own netfilter chains, which accept what arrives on tailscale0, so
# the Tailscale access rules are the only filter on tailnet traffic. Undo: `tailscale logout`, `apt-get remove tailscale`, then delete the two apt files named below.
set -Eeuo pipefail

. "$(dirname "$0")/lib.sh"

ROOT_UID="${TAILSCALE_ROOT_UID:-0}" # a test runs as someone else
OS_RELEASE="${OS_RELEASE:-/etc/os-release}"
KEYRING="${TAILSCALE_KEYRING:-/usr/share/keyrings/tailscale-archive-keyring.gpg}"
SOURCES_LIST="${TAILSCALE_SOURCES_LIST:-/etc/apt/sources.list.d/tailscale.list}"
REPO_URL="https://pkgs.tailscale.com/stable/ubuntu"
# Tailscale Inc. (Package repository signing key) <info@tailscale.com>, the key pkgs.tailscale.com publishes.
SIGNING_KEY_FINGERPRINT="2596A99EAAB33821893C0A79458CA832957F5868"
NODE_TAG="tag:server"
JOIN_SECONDS="${TAILSCALE_JOIN_SECONDS:-120}"
WORK_PARENT="${TAILSCALE_WORK_PARENT:-/run}" # tmpfs: a killed run or a power cut leaves no key on disk

umask 077
work=""
cleanup() { [ -z "$work" ] || rm -rf "$work"; }
trap cleanup EXIT
trap 'exit 143' TERM HUP INT # a killed run leaves no copy of the key behind: the EXIT trap removes it

give_up() { # <message>
  report "WARNING: Tailscale: $*"
  exit 0
}
on_unexpected_error() {
  [ "$BASH_SUBSHELL" -eq 0 ] || return 0
  trap - ERR
  give_up "the install stopped unexpectedly at line $1 of install-tailscale.sh; SSH still uses the public address, and the next deploy tries again"
}
trap 'on_unexpected_error $LINENO' ERR

authkey=""
if [ "${1:-}" = --authkey-stdin ]; then
  IFS= read -r -d '' authkey || true
  authkey="${authkey%$'\n'}"
fi

[ "$(id -u)" = "$ROOT_UID" ] || give_up "this must run as root; nothing was changed"

# The node's state and its tailnet name, from `tailscale status`; empty when Tailscale isn't installed or running.
backend_state() {
  command -v tailscale >/dev/null 2>&1 || return 0
  tailscale status --json --peers=false 2>/dev/null | sed -n 's/^[[:space:]]*"BackendState":[[:space:]]*"\([A-Za-z]*\)".*/\1/p' | head -n 1
}
node_name() {
  tailscale status --json --peers=false 2>/dev/null | sed -n 's/^[[:space:]]*"DNSName":[[:space:]]*"\([A-Za-z0-9.-]*\)".*/\1/p' | head -n 1 | sed 's/\.$//'
}

if [ "$(backend_state)" = Running ]; then
  report "the server is on the tailnet as $(node_name)"
  [ -z "$authkey" ] || report "WARNING: Tailscale: the server is already on the tailnet, so the key in TS_SERVER_AUTHKEY was not used; delete that secret"
  exit 0
fi

if [ -z "$authkey" ]; then
  report "the server is not on the tailnet; SSH uses the public address (setup: ops/README.md, Deploys over Tailscale)"
  exit 0
fi

# An auth key is `tskey-auth-` and letters, digits and dashes. The value itself is never printed.
[[ "$authkey" =~ ^tskey-auth-[A-Za-z0-9-]{10,200}$ ]] || give_up "TS_SERVER_AUTHKEY is not a Tailscale auth key; nothing was changed"

# 1. Ubuntu, and its release name for the repository path
os_id=$(sed -n 's/^ID=//p' "$OS_RELEASE" | tr -d '"')
codename=$(sed -n 's/^VERSION_CODENAME=//p' "$OS_RELEASE" | tr -d '"')
[ "$os_id" = ubuntu ] || give_up "this script supports Ubuntu only; nothing was changed"
[[ "$codename" =~ ^[a-z]{3,20}$ ]] || give_up "the Ubuntu release name could not be read; nothing was changed"

work=$(mktemp -d -p "$WORK_PARENT")

# 2. Tailscale from its official repository, with the signing key checked against the pinned fingerprint
if ! command -v tailscale >/dev/null 2>&1; then
  curl -fsSL --max-time 60 -o "$work/key.gpg" "$REPO_URL/$codename.noarmor.gpg" ||
    give_up "the repository signing key could not be downloaded; nothing was changed"
  fingerprints=$(gpg --show-keys --with-colons "$work/key.gpg" 2>/dev/null | awk -F: '$1 == "pub" { want = 1; next } want && $1 == "fpr" { print $10; want = 0 }')
  [ "$fingerprints" = "$SIGNING_KEY_FINGERPRINT" ] ||
    give_up "the downloaded repository signing key is not Tailscale's pinned key; nothing was changed"
  install -D -m 644 "$work/key.gpg" "$KEYRING"
  printf 'deb [signed-by=%s] %s %s main\n' "$KEYRING" "$REPO_URL" "$codename" > "$work/tailscale.list"
  install -D -m 644 "$work/tailscale.list" "$SOURCES_LIST"
  DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=120 update -qq >/dev/null ||
    give_up "apt could not read the package lists; Tailscale was not installed"
  DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=120 install -y -qq tailscale >/dev/null ||
    give_up "apt could not install the tailscale package"
  report "Tailscale $(tailscale version 2>/dev/null | head -n 1) installed from Tailscale's repository"
fi
systemctl enable --now tailscaled >/dev/null 2>&1 || give_up "the tailscaled service could not be started"

# 3. Join, with the key from a root-only file
printf '%s' "$authkey" > "$work/authkey"
authkey=""
timeout "$JOIN_SECONDS" tailscale up --reset --auth-key="file:$work/authkey" --advertise-tags="$NODE_TAG" \
  --accept-dns=false --accept-routes=false >/dev/null 2>&1 ||
  give_up "the server could not join the tailnet (an expired or used key, or the tag not allowed for it); SSH still uses the public address"
rm -f "$work/authkey"

[ "$(backend_state)" = Running ] || give_up "Tailscale did not report the server as running after the join"
report "the server joined the tailnet as $(node_name) ($NODE_TAG); set VPS_TAILNET_HOST to that name, then delete the secret TS_SERVER_AUTHKEY"
