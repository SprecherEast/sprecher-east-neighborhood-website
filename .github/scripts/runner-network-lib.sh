# shellcheck shell=bash
# What a runner can tell about its own reach to the server, used by the deploy and the preview sweep.
#
# `port_answers <host> <port> <seconds>`: whether the host accepts a TCP connection on the port within
# the seconds (no login, nothing sent). The deploy's wait for SSH (#1825) and its check that the
# app's ports are closed to the internet (#118) both use it.
port_answers() {
  timeout "$3" bash -c 'exec 3<>"/dev/tcp/$0/$1"' "$1" "$2" 2>/dev/null
}

# `runner_address`: this runner's public address, as plain IPv4 or IPv6, or "unknown" when the
# lookup fails or answers anything else (it is printed into a public log). A failed connection names
# it so the server's own logs, and the abuse lists, can be matched to the runner (#1676, #1825).
# ADDRESS_URL overrides where the runner asks.
runner_address() {
  local address
  address=$(curl -fsS --max-time 10 "${ADDRESS_URL:-https://api.ipify.org}" 2>/dev/null | head -c 64) || address=""
  if [[ "$address" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ || "$address" =~ ^[0-9A-Fa-f:]{2,45}$ ]]; then
    echo "$address"
  else
    echo unknown
  fi
}
