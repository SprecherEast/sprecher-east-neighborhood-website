// ops/server-network-facts.sh (#2089): where each nftables block rule sits. The report goes into the public
// Actions log, so the tests feed a sample `nft list ruleset` (Docker's tables and an address set included)
// and check that the table, chain, hook and kind of match come out and no address or set content ever does.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { OPS, write } from './umami-harness.mjs'

const BLOCKED = ['198.51.100.7', '203.0.113.0/24', '2001:db8::bad']

const DOCKER = `
table ip nat {
	chain DOCKER {
		iifname "docker0" counter packets 0 bytes 0 return
	}
	chain PREROUTING {
		type nat hook prerouting priority dstnat; policy accept;
		fib daddr type local counter packets 3 bytes 180 jump DOCKER
	}
}
table ip6 nat {
	chain DOCKER {
		iifname "docker0" counter packets 0 bytes 0 return
	}
}
table ip filter {
	chain DOCKER {
		iifname != "docker0" oifname "docker0" counter packets 0 bytes 0 drop
	}
	chain DOCKER-ISOLATION-STAGE-2 {
		oifname "docker0" counter packets 0 bytes 0 drop
		counter packets 0 bytes 0 return
	}
	chain FORWARD {
		type filter hook forward priority filter; policy drop;
		counter packets 0 bytes 0 jump DOCKER-ISOLATION-STAGE-1
	}
}
table ip6 filter {
	chain DOCKER {
		iifname != "docker0" oifname "docker0" counter packets 0 bytes 0 drop
	}
	chain FORWARD {
		type filter hook forward priority filter; policy drop;
	}
}
table ip raw {
	chain PREROUTING {
		type filter hook prerouting priority raw; policy accept;
		ip daddr 172.17.0.2 iifname != "docker0" counter packets 0 bytes 0 drop comment "10.9.8.7 stays shut"
	}
}
`

const OWN = `
table inet filter {
	set blocked {
		type ipv4_addr
		flags interval
		elements = { ${BLOCKED[0]}, ${BLOCKED[1]},
			     ${BLOCKED[2]} }
	}
	chain input {
		type filter hook input priority filter; policy accept;
		iifname "lo" accept
		ip saddr @blocked counter packets 5 bytes 300 drop
		ip saddr 192.0.2.44 drop
		tcp dport 25 drop
		tcp dport 23 reject with tcp reset
		ct state invalid drop
		iifname "eth0" ip saddr { 192.0.2.1, 192.0.2.2 } drop
	}
	chain output {
		type filter hook output priority filter; policy accept;
		oifname "lo" drop
	}
}
`

let dir = ''
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'network-facts-'))
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

// A bin folder holding only what the script needs, with `nft` printing the sample (or failing)
function run(ruleset, awk = 'awk') {
  const bin = path.join(dir, 'bin')
  fs.rmSync(bin, { recursive: true, force: true })
  fs.mkdirSync(bin, { recursive: true })
  for (const tool of [
    'bash',
    'grep',
    'sed',
    'sort',
    'uniq',
    'tr',
    'tail',
    'timeout',
    'id',
    'cat',
  ]) {
    const found = spawnSync('bash', ['-c', `command -v ${tool}`])
      .stdout.toString()
      .trim()
    fs.symlinkSync(found, path.join(bin, tool))
  }
  const awkPath = spawnSync('bash', ['-c', `command -v ${awk}`])
    .stdout.toString()
    .trim()
  fs.symlinkSync(awkPath, path.join(bin, 'awk'))
  write(path.join(dir, 'ruleset.txt'), ruleset ?? '')
  write(
    path.join(bin, 'nft'),
    ruleset === null
      ? '#!/bin/sh\nexit 1\n'
      : `#!/bin/sh\ncat "${path.join(dir, 'ruleset.txt')}"\n`,
    0o755,
  )
  const r = spawnSync(path.join(bin, 'bash'), [path.join(OPS, 'server-network-facts.sh')], {
    env: { PATH: bin },
    encoding: 'utf8',
  })
  const notice = (title) =>
    r.stdout.split('\n').find((l) => l.startsWith(`::notice title=Server network (${title})::`)) ??
    ''
  return {
    r,
    out: r.stdout,
    firewalls: notice('firewalls'),
    blocks: notice('nftables block rules'),
  }
}

describe('nftables block rules', () => {
  it('says which table, chain and hook each block rule sits in, with a general match', () => {
    const { r, firewalls, blocks } = run(DOCKER + OWN)
    expect(r.status).toBe(0)
    expect(firewalls).toContain('nftables: 6 tables, 11 drop or reject rules')
    expect(blocks).toContain('ip filter DOCKER [no hook]: 1 x Docker isolation')
    expect(blocks).toContain('ip6 filter DOCKER [no hook]: 1 x Docker isolation')
    expect(blocks).toContain('ip filter DOCKER-ISOLATION-STAGE-2 [no hook]: 1 x Docker isolation')
    expect(blocks).toContain(
      'ip raw PREROUTING [hook prerouting, priority raw]: 1 x destination address + Docker isolation',
    )
    expect(blocks).toContain('ip filter FORWARD [hook forward, priority filter]: drop policy')
    expect(blocks).toContain('ip6 filter FORWARD [hook forward, priority filter]: drop policy')
    expect(blocks).toContain('inet filter input [hook input, priority filter]: 1 x source set')
    expect(blocks).toContain('inet filter input [hook input, priority filter]: 1 x source address;')
    expect(blocks).toContain(
      'inet filter input [hook input, priority filter]: 1 x source address + other interface',
    )
    expect(blocks).toContain(
      'inet filter input [hook input, priority filter]: 2 x destination port',
    )
    expect(blocks).toContain(
      'inet filter input [hook input, priority filter]: 1 x connection state',
    )
    expect(blocks).toContain('inet filter output [hook output, priority filter]: 1 x interface lo')
  })

  it('states that input block rules could drop by source address', () => {
    const { blocks } = run(DOCKER + OWN)
    expect(blocks).toContain(
      "nftables could drop a runner's whole address: yes, 3 input, prerouting or ingress block rules match a source address or set, in a hooked chain or one it reaches by jump",
    )
  })

  it('says no when only Docker and port rules exist, and none drops by default on input', () => {
    const { blocks } = run(DOCKER)
    expect(blocks).toContain(
      'whole address: no, no input, prerouting or ingress block rule matches a source address',
    )
  })

  it('names a drop policy on an input chain that has no source rule', () => {
    const { blocks } = run(
      'table inet f {\n\tchain input {\n\t\ttype filter hook input priority filter; policy drop;\n\t\ttcp dport 22 accept\n\t}\n}\n',
    )
    expect(blocks).toContain('inet table#1 input [hook input, priority filter]: drop policy')
    expect(blocks).toContain(
      'whole address: only by default: 1 drop policies or unconditional drops',
    )
  })

  it('never prints an address, a set member or a comment', () => {
    const { out } = run(DOCKER + OWN)
    for (const secret of [
      ...BLOCKED,
      '192.0.2.44',
      '192.0.2.1',
      '172.17.0.2',
      '10.9.8.7',
      'stays shut',
    ])
      expect(out).not.toContain(secret)
    expect(out).not.toMatch(/\d+\.\d+\.\d+\.\d+/)
    expect(out).not.toMatch(/@blocked|blocked/)
  })

  it('reports an empty ruleset and an unreadable one plainly', () => {
    const empty = run('')
    expect(empty.firewalls).toContain('nftables: 0 tables, 0 drop or reject rules')
    expect(empty.blocks).toContain('whole address: no,')
    const unreadable = run(null)
    expect(unreadable.firewalls).toContain("nftables: can't be read")
    expect(unreadable.blocks).toBe('')
  })
})

const YES = "nftables could drop a runner's whole address: yes, 1 input"
const NO = "nftables could drop a runner's whole address: no,"

describe('block rules reached from a hooked chain, and names', () => {
  it('counts a source drop in a regular chain that input jumps to, even through another jump', () => {
    const { blocks } = run(`table ip filter {
	chain INPUT {
		type filter hook input priority filter; policy accept;
		counter packets 10 bytes 600 jump ufw-before
	}
	chain ufw-before {
		counter packets 1 bytes 60 goto ufw-user-input
	}
	chain ufw-user-input {
		ip saddr 198.51.100.0/24 counter packets 0 bytes 0 drop
	}
}`)
    expect(blocks).toContain('ip filter ufw-user-input [no hook]: 1 x source address')
    expect(blocks).toContain(YES)
    expect(blocks).not.toContain('198.51')
  })

  it('does not count a source drop in a chain nothing hooked reaches, or one only forward reaches', () => {
    const lone = run(`table ip filter {
	chain orphan {
		ip saddr 198.51.100.9 drop
	}
	chain FORWARD {
		type filter hook forward priority filter; policy accept;
		jump orphan
	}
}`)
    expect(lone.blocks).toContain(NO)
  })

  it('survives a jump loop', () => {
    const { blocks } = run(`table ip f {
	chain a {
		type filter hook input priority filter; policy accept;
		jump b
	}
	chain b {
		ip saddr 192.0.2.5 drop
		jump a
	}
}`)
    expect(blocks).toContain(YES)
  })

  it('counts a netdev ingress hook', () => {
    const { blocks } = run(`table netdev f {
	chain ingress {
		type filter hook ingress device "lo" priority filter; policy accept;
		ip saddr 192.0.2.5 drop
	}
}`)
    expect(blocks).toContain(
      'netdev table#1 ingress [hook ingress, priority filter]: 1 x source address',
    )
    expect(blocks).toContain(YES)
  })

  it('treats a verdict map that can resolve to drop as a block rule, without printing its contents', () => {
    const ruleset = `table inet f {
	map bans {
		type ipv4_addr : verdict
		elements = { 203.0.113.9 : drop,
			     203.0.113.10 : accept }
	}
	map fine {
		type ipv4_addr : verdict
		elements = { 203.0.113.11 : accept }
	}
	chain input {
		type filter hook input priority filter; policy accept;
		ip saddr vmap @bans
		ip saddr vmap @fine
		ip saddr vmap { 192.0.2.8 : drop }
	}
}`
    const { blocks, out } = run(ruleset)
    expect(blocks).toContain('inet table#1 input [hook input, priority filter]: 1 x source set')
    expect(blocks).toContain('1 x source address')
    expect(blocks).toContain('yes, 2 input')
    expect(out).not.toMatch(/\d+\.\d+\.\d+\.\d+|bans|fine/)
  })

  it('prints a neutral placeholder for any table or chain name off the list of well-known names', () => {
    const { out, blocks } = run(`table ip 192.0.2.77 {
	chain c {
		type filter hook input priority 0; policy accept;
		tcp dport 25 drop
	}
}
table inet ban-198-51-100-7 {
	chain ban_203_0_113_9 {
		drop
	}
	chain 2001:db8::99 {
		drop
	}
	chain input {
		type filter hook input priority filter; policy accept;
		tcp dport 22 drop
	}
	chain 198-51-100-7 {
		drop
	}
}
table ip filter {
	chain ufw-user-input {
		drop
	}
	chain f2b-sshd {
		drop
	}
	chain DOCKER-ISOLATION-STAGE-2 {
		drop
	}
}`)
    expect(blocks).toContain('ip table#1 chain#1 [hook input, priority 0]: 1 x destination port')
    expect(blocks).toContain('inet table#2 chain#1 [no hook]: 1 x all traffic')
    expect(blocks).toContain('inet table#2 chain#2 [no hook]: 1 x all traffic')
    expect(blocks).toContain(
      'inet table#2 input [hook input, priority filter]: 1 x destination port',
    )
    expect(blocks).toContain('inet table#2 chain#3 [no hook]: 1 x all traffic')
    expect(blocks).toContain('ip filter ufw-user-input [no hook]: 1 x all traffic')
    expect(blocks).toContain('ip filter f2b-sshd [no hook]: 1 x all traffic')
    expect(blocks).toContain('ip filter DOCKER-ISOLATION-STAGE-2 [no hook]: 1 x all traffic')
    expect(out).not.toMatch(/\d+[-_.:]\d+|192|198|203|db8/)
  })

  const have = (tool) => spawnSync('bash', ['-c', `command -v ${tool}`]).status === 0
  it.skipIf(!have('mawk') || !have('gawk'))('prints the same under mawk and gawk', () => {
    const ruleset =
      DOCKER +
      OWN +
      `table ip x {\n\tchain INPUT {\n\t\ttype filter hook input priority filter; policy accept;\n\t\tjump u\n\t}\n\tchain u {\n\t\tip saddr 192.0.2.5 drop\n\t}\n}\n`
    const a = run(ruleset, 'mawk').out
    const b = run(ruleset, 'gawk').out
    expect(a).toContain('ip table#1 chain#1 [no hook]')
    expect(a).toBe(b)
  })

  const hooked = (rules) => `table ip filter {
	set bans {
		type ipv4_addr
		elements = { 203.0.113.9 }
	}
	map m {
		type ipv4_addr : verdict
		elements = { 203.0.113.9 : jump blk, 203.0.113.10 : accept }
	}
	chain blk {
		log prefix "banned 203.0.113.9 " drop
	}
	chain INPUT {
		type filter hook input priority filter; policy accept;
${rules}
	}
	chain a/b {
		ip saddr 198.51.100.1 drop
	}
	chain ban@1 {
		reject
	}
	chain x:y {
		reject
	}
	chain a$b {
		reject
	}
}`

  it('counts a source match that only jumps to a chain that blocks', () => {
    const { blocks, out } = run(hooked('\t\tip saddr 198.51.100.7 jump blk'))
    expect(blocks).toContain('ip filter chain#1 [no hook]: 1 x all traffic')
    expect(blocks).toContain(YES)
    expect(out).not.toMatch(/198|203|banned/)
  })

  it('counts a source set match, a named map with a jump element and an inline map with goto', () => {
    expect(run(hooked('\t\tip saddr @bans goto blk')).blocks).toContain(YES)
    expect(run(hooked('\t\tip saddr vmap @m')).blocks).toContain(YES)
    expect(
      run(hooked('\t\tip saddr vmap { 192.0.2.8 : accept, 192.0.2.9 : goto blk }')).blocks,
    ).toContain(YES)
  })

  it('counts a per-source rate rule that jumps to a chain that rejects (ufw limit)', () => {
    const { blocks } = run(`table ip filter {
	chain INPUT {
		type filter hook input priority filter; policy accept;
		tcp dport 22 xt match "recent" counter packets 0 bytes 0 jump ufw-user-limit
	}
	chain ufw-user-limit {
		reject with icmp type port-unreachable
	}
}`)
    expect(blocks).toContain(YES)
  })

  it('does not count a jump with no source match, even to a chain that blocks', () => {
    expect(run(hooked('\t\ttcp dport 22 jump blk')).blocks).toContain(NO)
    expect(run(hooked('\t\tip saddr 198.51.100.7 jump nowhere')).blocks).toContain(NO)
  })

  it('follows a jump target whole, whatever characters its name holds', () => {
    for (const name of ['a/b', 'ban@1', 'x:y', 'a$b']) {
      const body = `\t\tip saddr 198.51.100.7 jump ${name}`
      expect(run(hooked(body)).blocks, name).toContain('whole address: yes,')
    }
    expect(run(hooked('\t\tip saddr 198.51.100.7 jump a')).blocks).toContain(NO)
  })

  it('treats a final drop-all rule in an input chain as dropping by default', () => {
    const { blocks } = run(`table inet f {
	chain input {
		type filter hook input priority filter; policy accept;
		tcp dport 22 ip saddr @admins accept
		counter packets 4 bytes 240 reject with icmpx admin-prohibited
	}
}`)
    expect(blocks).toContain(
      'whole address: only by default: 1 drop policies or unconditional drops',
    )
    const viaJump = run(hooked('\t\tjump blk').replace('chain INPUT', 'chain INPUT'))
    expect(viaJump.blocks).toContain('only by default')
  })

  it('does not call a reverse-path check an address ban', () => {
    const { blocks } = run(`table inet f {
	chain input {
		type filter hook input priority filter; policy accept;
		fib saddr . iif oif missing drop
	}
}`)
    expect(blocks).toContain('1 x reverse-path check')
    expect(blocks).toContain(NO)
  })

  it.skipIf(!have('mawk') || !have('gawk'))(
    'prints the same under both for jumps, maps and odd names',
    () => {
      for (const body of [
        '\t\tip saddr vmap @m',
        '\t\tip saddr 198.51.100.7 jump a/b',
        '\t\tip saddr @bans goto blk',
        '\t\tjump blk',
      ])
        expect(run(hooked(body), 'mawk').out).toBe(run(hooked(body), 'gawk').out)
    },
  )

  it("counts an ipset match as a source match, for a direct ban and through CrowdSec's chain", () => {
    const direct = run(`table ip filter {
	chain INPUT {
		type filter hook input priority filter; policy accept;
		ip protocol tcp tcp dport 22 xt match "set" counter packets 0 bytes 0 reject
	}
}`)
    expect(direct.blocks).toContain('1 x ipset match + destination port')
    expect(direct.blocks).toContain('whole address: yes,')
    const crowd = run(`table ip filter {
	chain INPUT {
		type filter hook input priority filter; policy accept;
		counter packets 9 bytes 90 jump CROWDSEC_CHAIN
	}
	chain CROWDSEC_CHAIN {
		xt match "set" counter packets 0 bytes 0 drop
	}
}`)
    expect(crowd.blocks).toContain('ip filter CROWDSEC_CHAIN [no hook]: 1 x ipset match')
    expect(crowd.blocks).toContain('whole address: yes,')
    expect(crowd.blocks).not.toContain('all traffic')
  })

  it('treats a final reject with a protocol clause as dropping by default', () => {
    for (const last of [
      'counter packets 0 bytes 0 reject with icmp type host-prohibited',
      'reject with icmpv6 type admin-prohibited',
      'counter reject with tcp reset',
    ]) {
      const { blocks } = run(`table inet f {
	chain input {
		type filter hook input priority filter; policy accept;
		tcp dport 22 ip saddr 203.0.113.0/24 accept
		${last}
	}
}`)
      expect(blocks, last).toContain('only by default')
    }
  })

  it('sees a drop that is not the last element of an inline verdict map', () => {
    const body = (v) => `table inet t {
	chain in {
		type filter hook input priority filter; policy accept;
		${v}
	}
}`
    expect(
      run(body('ip saddr vmap { 192.0.2.1 : drop, 192.0.2.2 : accept, 192.0.2.3 : accept }'))
        .blocks,
    ).toContain('whole address: yes,')
    expect(run(body('ct state vmap { invalid : drop, established : accept }')).blocks).toContain(
      '1 x connection state',
    )
  })

  it('prints the CrowdSec iptables chain name as it is', () => {
    const { blocks } = run(`table ip filter {
	chain CROWDSEC_CHAIN {
		drop
	}
}`)
    expect(blocks).toContain('ip filter CROWDSEC_CHAIN [no hook]')
  })

  it.skipIf(!have('mawk') || !have('gawk'))(
    'prints the same under both for ipset and reject-with rulesets',
    () => {
      const r = `table ip filter {\n\tchain INPUT {\n\t\ttype filter hook input priority filter; policy accept;\n\t\txt match "set" counter drop\n\t\treject with icmp type host-prohibited\n\t\tip saddr vmap { 192.0.2.1 : drop, 192.0.2.2 : accept }\n\t}\n}\n`
      expect(run(r, 'mawk').out).toBe(run(r, 'gawk').out)
    },
  )
})
