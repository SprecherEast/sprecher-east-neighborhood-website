#!/usr/bin/env bash
# Which way the vps-ssh action's `ssh vps` goes (#2121): over the private Tailscale network (the tailnet) or over the
# server's public address, as before. Some GitHub runners get no answer from the public address (#1825, #1993); the
# tailnet does not depend on the runner's address.
#
#   plan  writes join=true when the runner should join the tailnet: only when the tailnet host, the federated
#         identity's client ID and its audience are all set. None set (pull request previews, and production before
#         the Tailscale setup) is today's path, without a word; some set is a warning, and the public path.
#   pick  writes route=tailnet when the plan joined and the join step succeeded, otherwise route=public; a planned
#         join that failed is a warning, so a fallback is never silent.
#
# Environment: TAILNET_HOST, TS_CLIENT_ID, TS_AUDIENCE (plan and pick); JOIN (the plan's answer) and JOINED (the join
# step's outcome: success, failure, cancelled or skipped) for pick. None of them is secret; the public host never
# passes through this script, so nothing it writes can show it.
set -euo pipefail

mode="${1:-}"
TAILNET_HOST="${TAILNET_HOST:-}"
TS_CLIENT_ID="${TS_CLIENT_ID:-}"
TS_AUDIENCE="${TS_AUDIENCE:-}"

# A DNS name (a MagicDNS short or full name) or a tailnet IPv4 address: letters, digits, dots and dashes, no leading
# dash or dot and no empty label, so the value can never read as an ssh option or a second config word.
host_name_ok() {
  [[ "$1" =~ ^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$ ]] && ((${#1} <= 253))
}

case "$mode" in
  plan)
    set=0
    for value in "$TAILNET_HOST" "$TS_CLIENT_ID" "$TS_AUDIENCE"; do [ -z "$value" ] || set=$((set + 1)); done
    join=false
    if ((set == 0)); then
      echo "Tailscale is not set up for this job: SSH uses the public address."
    elif ((set < 3)); then
      echo "::warning title=Tailscale::only some of the Tailscale values (TS_OAUTH_CLIENT_ID, TS_AUDIENCE, VPS_TAILNET_HOST) are set, so SSH uses the public address"
    elif ! host_name_ok "$TAILNET_HOST"; then
      echo "::warning title=Tailscale::VPS_TAILNET_HOST is not a host name or address, so SSH uses the public address"
    else
      join=true
    fi
    echo "join=$join" >> "$GITHUB_OUTPUT"
    ;;
  pick)
    route=public
    if [ "${JOIN:-}" = true ]; then
      if [ "${JOINED:-}" = success ]; then
        route=tailnet
        echo "::notice title=SSH::over the tailnet to $TAILNET_HOST"
      else
        echo "::warning title=Tailscale::this runner could not join the tailnet (${JOINED:-no result}), so SSH falls back to the public address"
      fi
    fi
    echo "route=$route" >> "$GITHUB_OUTPUT"
    ;;
  *)
    echo "usage: ssh-route.sh plan|pick" >&2
    exit 2
    ;;
esac
