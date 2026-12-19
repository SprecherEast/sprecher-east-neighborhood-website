# shellcheck shell=bash
# Reports which firewall and ban tools are active on the server, read only (#1825). Some GitHub
# runners get no answer from the server at all; this shows whether anything on the server itself
# could be dropping them, so the cause can be told apart from Hostinger's network firewall.
#
# Not run from a file on the server: the deploy workflow sends this script to `bash -s` over SSH,
# like ops/server-facts.sh. It changes nothing, and prints states and counts only, never an address,
# because the Actions log of this public repository can be read by anyone.
# It prints five GitHub annotations (who checked, ban tools, firewalls, nftables block rules, SSH), because GitHub shows only
# about ten per step; the block rules list family, table, chain, hook and a general match (#2089); a tool that isn't installed, or can't be read as this account, says so. Each
# slow tool gets 20 seconds at most, and the workflow step two minutes.
set -uo pipefail

# Facts gather in one line per group; `flush` prints the group as one annotation.
line=""
add() { line="${line:+$line; }$*"; }
flush() { echo "::notice title=Server network ($1)::${line:-nothing to report}"; line=""; }
t() { timeout 20 "$@"; }
has() { command -v "$1" >/dev/null 2>&1; }
count() { grep -cE "$1" 2>/dev/null || true; } # reads stdin; prints 0 when nothing matches

# Reads `nft list ruleset` on stdin; prints one tab-separated line per block rule (B) or drop policy (P):
# kind, "family table chain", hook and priority (or "no hook"), a general match description, and 1 when
# the rule matches a source address or set. Names are checked, quoted text (comments, interface names)
# is reduced to a fixed vocabulary, and sets are skipped, so no address or set content can come out.
nft_block_rules() {
  awk '
    function clean(s) { return (s ~ /^[A-Za-z0-9_.-]+$/ && s !~ /[0-9][.:]/ && length(s) <= 40) ? s : "?" }
    function where() { return fam " " tab " " chain }
    function add(p) { parts = parts (parts == "" ? "" : " + ") p }
    # Marks a chain and every chain it jumps or goes to, once, and reports its source-address block rules.
    function reach(c, word,   n, i, t) {
      if ((c in seen) || !(c in known)) return
      seen[c] = 1
      for (i = 0; i < srcn[c]; i++) printf "S\t%s\n", word
      n = split(jmp[c], t, " ")
      for (i = 1; i <= n; i++) reach(substr(c, 1, index(c, SUBSEP)) t[i], word)
    }
    /^[[:space:]]*table [^{]*[{][[:space:]]*$/ { fam = clean($2); tab = (NF == 4) ? clean($3) : "?"; key = $2 " " $3; intable = 1; blk = ""; next }
    /^[[:space:]]*}[[:space:]]*$/ { if (blk != "") blk = ""; else intable = 0; curmap = ""; next }
    !intable { next }
    blk == "" && /^[[:space:]]*chain [^{]*[{][[:space:]]*$/ { chain = clean($2); raw = key SUBSEP $2; known[raw] = 1; hook = "no hook"; blk = "chain"; next }
    blk == "" && /^[[:space:]]*map [^{]*[{][[:space:]]*$/ { curmap = key SUBSEP $2; blk = "other"; next }
    blk == "" && /[{][[:space:]]*$/ { blk = "other"; next }
    blk == "other" && curmap != "" && /(^|[[:space:]])(drop|reject)([[:space:]]|,|$)/ { mapdrop[curmap] = 1; next }
    blk != "chain" { next }
    /^[[:space:]]*type [^;]*;/ {
      if (match($0, /hook [A-Za-z]+/)) {
        hook = substr($0, RSTART, RLENGTH)
        word = substr(hook, 6)
        if (word == "input" || word == "prerouting" || word == "ingress") base[raw] = word
        if (match($0, /priority [^;]*/)) { prio = substr($0, RSTART + 9, RLENGTH - 9); gsub(/[^A-Za-z0-9 +-]/, "", prio); hook = hook ", priority " prio }
      }
      if ($0 ~ /policy drop/) printf "P\t%s\t%s\tpolicy drop\t0\n", where(), hook
      next
    }
    {
      s = $0
      gsub(/comment "[^"]*"/, "", s)
      lo = (s ~ /(iifname|oifname|iif|oif)[[:space:]]+(!=[[:space:]]+)?"lo"/)
      dock = (s ~ /(iifname|oifname|iif|oif)[[:space:]]+(!=[[:space:]]+)?"(docker|br-|veth)/)
      ifc = (s ~ /(^|[[:space:]])(iifname|oifname|iif|oif)[[:space:]]/)
      gsub(/"[^"]*"/, "", s)
      t = s
      while (match(t, /(jump|goto)[[:space:]]+[A-Za-z0-9_.-]+/)) {
        split(substr(t, RSTART, RLENGTH), tok, /[[:space:]]+/)
        jmp[raw] = jmp[raw] " " tok[2]
        t = substr(t, RSTART + RLENGTH)
      }
      block = (s ~ /(^|[[:space:]])(drop|reject)([[:space:]]|$)/)
      if (!block && match(s, /vmap[[:space:]]+@[A-Za-z0-9_.-]+/)) {
        split(substr(s, RSTART, RLENGTH), tok, /[[:space:]]+@/)
        block = ((key SUBSEP tok[2]) in mapdrop)
      }
      if (!block) next
      parts = ""
      src = (s ~ /saddr/)
      if (s ~ /saddr[[:space:]]+(!=[[:space:]]+|==[[:space:]]+|vmap[[:space:]]+)?@/ || s ~ /saddr[[:space:]]+[.][[:space:]]/) add("source set"); else if (src) add("source address")
      if (s ~ /daddr[[:space:]]+(!=[[:space:]]+|==[[:space:]]+|vmap[[:space:]]+)?@/ || s ~ /daddr[[:space:]]+[.][[:space:]]/) add("destination set"); else if (s ~ /daddr/) add("destination address")
      if (s ~ /sport/) add("source port")
      if (s ~ /dport/) add("destination port")
      else if (s !~ /sport/ && s ~ /(^|[[:space:]])(tcp|udp|icmp|icmpv6|sctp|l4proto|protocol)[[:space:]]/) add("protocol")
      if (s ~ /ct state/) add("connection state")
      if (s ~ /limit rate/) add("rate limit")
      if (lo) add("interface lo"); else if (dock) add("Docker isolation"); else if (ifc) add("other interface")
      if (parts == "") parts = "all traffic"
      if (src) srcn[raw]++
      printf "B\t%s\t%s\t%s\t%d\n", where(), hook, parts, src
    }
    # Source-address block rules count when their chain is a hooked base chain or is reached from one.
    END { for (c in base) reach(c, base[c]) }
  '
}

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
    blocks=$(nft_block_rules <<<"$ruleset")
    add "nftables: $(count '^[[:space:]]*table ' <<<"$ruleset") tables, $(count '^B' <<<"$blocks") drop or reject rules"
  else
    blocks=""; unreadable=1
    add "nftables: can't be read"
  fi
fi
flush firewalls

# Where each nftables block rule sits (#2089), so the server's own firewall can be ruled in or out.
# Only family, table, chain, hook and a general kind of match are printed, never an address or a set's contents.
if has nft && [ -z "${unreadable:-}" ]; then
  src_rules=0 base_drops=0
  while read -r n rest; do
    IFS=$'\t' read -r kind where hook desc _ <<<"$rest"
    case "$kind" in
      B) add "$where [$hook]: $n x $desc" ;;
      P) add "$where [$hook]: drop policy" ;;
      S) src_rules=$((src_rules + n)) ;;
    esac
    case "$hook" in "hook input"* | "hook prerouting"* | "hook ingress"*)
      [ "$kind" = P ] && base_drops=$((base_drops + n)) ;;
    esac
  done < <(sort <<<"$blocks" | uniq -c | grep -v "^[[:space:]]*1[[:space:]]*$")
  if [ "$src_rules" -gt 0 ]; then
    verdict="yes, $src_rules input, prerouting or ingress block rules match a source address or set, in a hooked chain or one it jumps to"
  elif [ "$base_drops" -gt 0 ]; then
    verdict="only by default: $base_drops input, prerouting or ingress chains drop what no rule accepts, and no block rule there matches a source address"
  else
    verdict="no, no input, prerouting or ingress block rule matches a source address and no such chain drops by default"
  fi
  add "nftables could drop a runner's whole address: $verdict"
  flush "nftables block rules"
fi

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
