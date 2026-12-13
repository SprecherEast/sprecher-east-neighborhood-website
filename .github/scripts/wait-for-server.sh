#!/usr/bin/env bash
# Waits until the server answers this runner on the SSH port, with growing waits between tries (#1825).
#
# Some GitHub runners get no answer at all from the server: the connection is dropped, not refused,
# on every port, while other runners deploy normally in the same minute. Hostinger's network
# firewall drops an address after failed logins, heavy traffic or prior abuse reports, and hosted
# runners use shared cloud addresses, so a runner can start out on an address that is already
# listed. A short block clears with time, which the waits here cover. A listed address doesn't, so
# after the last try the script names the runner's public address and whether the server's web port
# answers it (a block on the address silences every port), for checking against the abuse lists,
# and the workflow hands the deploy to a fresh runner.
#
# Only a TCP connection is opened, never a login, so it works for every account the vps-ssh action
# serves (the preview account runs a fixed command). sshd logs such a connection as closed before
# login; fail2ban's sshd filter counts those only in its aggressive or ddos mode, so if the server
# report (ops/server-network-facts.sh) ever shows fail2ban running, check that its mode is normal.
#
# Environment: HOST, PORT (default 22), TRIES (default 1), WAITS (seconds before tries 2, 3...;
# default "15 30 60 120", the last one repeats), CONNECT_SECONDS (default 20), WEB_URL (default
# http://HOST/, which the server's catch-all answers with a redirect), ADDRESS_URL (where the runner
# learns its public address), GITHUB_OUTPUT.
# Writes reachable=true|false to $GITHUB_OUTPUT and exits 1 when the server never answered.
set -euo pipefail

: "${HOST:?}"
PORT="${PORT:-22}"
TRIES="${TRIES:-1}"
read -r -a waits <<<"${WAITS:-15 30 60 120}"
CONNECT_SECONDS="${CONNECT_SECONDS:-20}"
ADDRESS_URL="${ADDRESS_URL:-https://api.ipify.org}"
OUTPUT="${GITHUB_OUTPUT:-/dev/null}"

[[ "$TRIES" =~ ^[1-9][0-9]?$ ]] || { echo "::error title=SSH::TRIES must be a number from 1 to 99"; exit 2; }
[[ "$PORT" =~ ^[0-9]{1,5}$ ]] || { echo "::error title=SSH::the SSH port is not a number"; exit 2; }

answers() { timeout "$CONNECT_SECONDS" bash -c 'exec 3<>"/dev/tcp/$0/$1"' "$HOST" "$PORT" 2>/dev/null; }

# The runner's public address, if the lookup gives a plain IPv4 or IPv6 address, else "unknown".
runner_address() {
  local address
  address=$(curl -s --max-time 10 "$ADDRESS_URL" 2>/dev/null | head -c 64 || true)
  if [[ "$address" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ || "$address" =~ ^[0-9A-Fa-f:]+$ ]]; then
    echo "$address"
  else
    echo unknown
  fi
}

started=$SECONDS
for ((try = 1; try <= TRIES; try++)); do
  if ((try > 1)); then
    index=$((try - 2))
    ((index < ${#waits[@]})) || index=$((${#waits[@]} - 1))
    sleep "${waits[$index]}"
  fi
  if answers; then
    ((try == 1)) || echo "::notice title=SSH::the server answered on try $try of $TRIES, after $((SECONDS - started)) s"
    echo "reachable=true" >>"$OUTPUT"
    exit 0
  fi
  echo "SSH port: no answer on try $try of $TRIES"
done

address=$(runner_address)
code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "${WEB_URL:-http://$HOST/}" 2>/dev/null || true)
if [ -n "$code" ] && [ "$code" != 000 ]; then web="answered $code"; else web="no answer"; fi
echo "reachable=false" >>"$OUTPUT"
echo "::error title=SSH::the server gave this runner no answer on its SSH port, $TRIES tries over $((SECONDS - started)) s. Runner address: $address. The web port from this runner: $web. When the web port is silent too, the runner's address is blocked as a whole, not just SSH (#1825)."
exit 1
