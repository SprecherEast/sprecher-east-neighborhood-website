# shellcheck shell=bash
# Reports which firewall and ban tools are active on the server, read only (#1825). Some GitHub
# runners get no answer from the server at all; this shows whether anything on the server itself
# could be dropping them, so the cause can be told apart from Hostinger's network firewall.
#
# Not run from a file on the server: the deploy workflow sends this script to `bash -s` over SSH,
# like ops/server-facts.sh. It changes nothing, and prints states and counts only, never an address,
# because the Actions log of this public repository can be read by anyone.
# It prints four GitHub annotations (who checked, ban tools, firewalls, SSH), because GitHub shows only
# about ten per step; a tool that isn't installed, or can't be read as this account, says so. Each
# slow tool gets 20 seconds at most, and the workflow step two minutes.
set -uo pipefail

# Facts gather in one line per group; `flush` prints the group as one annotation.
line=""
add() { line="${line:+$line; }$*"; }
flush() { echo "::notice title=Server network ($1)::${line:-nothing to report}"; line=""; }
t() { timeout 20 "$@"; }
has() { command -v "$1" >/dev/null 2>&1; }
count() { grep -cE "$1" 2>/dev/null || true; } # reads stdin; prints 0 when nothing matches

echo "::notice title=Server network::checked as $( [ "$(id -u)" = 0 ] && echo root || echo "a non-root account, so some tools can't be read" )"

# Ban tools: anything that drops an address after failed logins or heavy traffic.
for unit in fail2ban crowdsec sshguard lfd denyhosts; do
  state=$(systemctl is-active "$unit" 2>/dev/null || true)
  [ -n "$state" ] || state="not installed"
  [ "$state" = inactive ] && ! systemctl cat "$unit" >/dev/null 2>&1 && state="not installed"
  add "$unit: $state"
done
if has fail2ban-client && t fail2ban-client ping >/dev/null 2>&1; then
  jails=$(t fail2ban-client status 2>/dev/null | sed -n 's/.*Jail list:[[:space:]]*//p' | tr -d ' ' | tr ',' ' ')
  for jail in $jails; do
    [[ "$jail" =~ ^[A-Za-z0-9_.-]+$ ]] || continue
    status=$(t fail2ban-client status "$jail" 2>/dev/null)
    now=$(sed -n 's/.*Currently banned:[[:space:]]*//p' <<<"$status")
    total=$(sed -n 's/.*Total banned:[[:space:]]*//p' <<<"$status")
    bantime=$(t fail2ban-client get "$jail" bantime 2>/dev/null | tail -n 1)
    add "fail2ban jail $jail: ${now:-?} addresses banned now, ${total:-?} since it started, ban time ${bantime:-?} s"
  done
fi
if has cscli; then
  if raw=$(t cscli decisions list -o raw 2>/dev/null); then
    add "crowdsec: $(tail -n +2 <<<"$raw" | count .) active decisions"
  else
    add "crowdsec: decisions can't be read"
  fi
fi
flush "ban tools"

# Firewalls on the server.
if has ufw; then
  ufw_state=$(t ufw status 2>/dev/null | sed -n 's/^Status:[[:space:]]*//p')
  add "ufw: ${ufw_state:-unreadable}"
fi
if has iptables; then
  if rules=$(t iptables -S INPUT 2>/dev/null); then
    add "iptables INPUT: policy $(sed -n 's/^-P INPUT //p' <<<"$rules"), $(count ' -j (DROP|REJECT)' <<<"$rules") drop or reject rules"
  else
    add "iptables INPUT: can't be read"
  fi
fi
if has nft; then
  if ruleset=$(t nft list ruleset 2>/dev/null); then
    add "nftables: $(count '^[[:space:]]*table ' <<<"$ruleset") tables, $(count '(^|[[:space:]])(drop|reject)([[:space:]]|$)' <<<"$ruleset") drop or reject rules"
  else
    add "nftables: can't be read"
  fi
fi
flush firewalls

# The SSH server's own limits, and how much login noise it gets (a sign of what a ban tool reacts to).
if has sshd && limits=$(t sshd -T 2>/dev/null); then
  add "sshd: $(grep -iE '^(maxstartups|maxauthtries|persourcepenalties) ' <<<"$limits" | tr '\n' ';' | sed 's/;$//')"
fi
if has journalctl; then
  if journal=$(t journalctl -q --since '-24h' -u ssh -u sshd 2>/dev/null); then
    add "SSH logins refused in the last 24 hours: $(count 'Failed password|Invalid user|authentication failure' <<<"$journal")"
  else
    add "SSH logins refused in the last 24 hours: can't be read"
  fi
fi
flush SSH
exit 0
