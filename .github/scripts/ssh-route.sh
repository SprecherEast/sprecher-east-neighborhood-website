#!/usr/bin/env bash
# Which way the vps-ssh action's `ssh vps` goes (#2121): over the private Tailscale network (the tailnet) or over the
# server's public address, as before. Some GitHub runners get no answer from the public address (#1825, #1993); the
# tailnet does not depend on the runner's address.
#
#   plan  writes join=true when the runner should join the tailnet: only when the tailnet host, the federated
#         identity's client ID and its audience are all set. None set (pull request previews, and production or the
#         preview sweep before the Tailscale setup) is today's path, without a word; some set is a warning, and the
#         public path. Which repository variables hold them depends on the job (deploy.yml, preview-sweep.yml), so
#         the warning names the missing values by what they are.
#   pick  writes route=tailnet when the plan joined, the join step succeeded and the server answers on its SSH port
#         over the tailnet, otherwise route=public. The join's own check is a Tailscale ping, which proves the path to
#         the server but not that the access rules let SSH through or that sshd answers there, hence the port probe.
#         A planned join that failed, or a port that gives no answer, is a warning, so a fallback is never silent.
#
# Environment: TAILNET_HOST, TS_CLIENT_ID, TS_AUDIENCE (plan and pick); JOIN (the plan's answer), JOINED (the join
# step's outcome: success, failure, cancelled or skipped), TS_TAG (the tag the runner joined as, default tag:ci),
# PORT (default 22) and CONNECT_SECONDS (default 10) for pick.
# None of them is secret; the public host never passes through this script, so nothing it writes can show it.
set -euo pipefail

mode="${1:-}"
TAILNET_HOST="${TAILNET_HOST:-}"
TS_CLIENT_ID="${TS_CLIENT_ID:-}"
TS_AUDIENCE="${TS_AUDIENCE:-}"

# shellcheck source=runner-network-lib.sh
. "${BASH_SOURCE[0]%/*}/runner-network-lib.sh"

# A DNS name (a MagicDNS short or full name) or a tailnet IPv4 address: letters, digits, dots and dashes, no leading
# dash or dot and no empty label, so the value can never read as an ssh option or a second config word.
host_name_ok() {
  [[ "$1" =~ ^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$ ]] && ((${#1} <= 253))
}

case "$mode" in
  plan)
    missing=()
    [ -n "$TAILNET_HOST" ] || missing+=("the tailnet host")
    [ -n "$TS_CLIENT_ID" ] || missing+=("the federated identity's client ID")
    [ -n "$TS_AUDIENCE" ] || missing+=("the federated identity's audience")
    join=false
    if ((${#missing[@]} == 3)); then
      echo "Tailscale is not set up for this job: SSH uses the public address."
    elif ((${#missing[@]} > 0)); then
      if ((${#missing[@]} == 2)); then list="${missing[0]} and ${missing[1]}"; else list="${missing[0]}"; fi
      echo "::warning title=Tailscale::this job's Tailscale setup is missing $list, so SSH uses the public address"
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
      if [ "${JOINED:-}" != success ]; then
        echo "::warning title=Tailscale::this runner could not join the tailnet (${JOINED:-no result}), so SSH falls back to the public address"
      elif ! port_answers "$TAILNET_HOST" "${PORT:-22}" "${CONNECT_SECONDS:-10}"; then
        echo "::warning title=Tailscale::the server gave no answer on its SSH port over the tailnet (check the access rules allow ${TS_TAG:-tag:ci} to that port), so SSH falls back to the public address"
      else
        route=tailnet
        echo "::notice title=SSH::over the tailnet to $TAILNET_HOST"
      fi
    fi
    echo "route=$route" >> "$GITHUB_OUTPUT"
    ;;
  *)
    echo "usage: ssh-route.sh plan|pick" >&2
    exit 2
    ;;
esac
