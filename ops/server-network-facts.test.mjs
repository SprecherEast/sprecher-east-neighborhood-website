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
      "nftables could drop a runner's whole address: yes, 3 input, prerouting or ingress block rules match a source address or set, in a hooked chain or one it jumps to",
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
    expect(blocks).toContain('inet f input [hook input, priority filter]: drop policy')
    expect(blocks).toContain(
      'whole address: only by default: 1 input, prerouting or ingress chains drop',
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
    expect(blocks).toContain('netdev f ingress [hook ingress, priority filter]: 1 x source address')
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
    expect(blocks).toContain('inet f input [hook input, priority filter]: 1 x source set')
    expect(blocks).toContain('1 x source address')
    expect(blocks).toContain('yes, 2 input')
    expect(out).not.toMatch(/\d+\.\d+\.\d+\.\d+|bans|fine/)
  })

  it('prints ? for a table or chain name that holds an address', () => {
    const { out, blocks } = run(`table ip 192.0.2.77 {
	chain c {
		type filter hook input priority 0; policy accept;
		tcp dport 25 drop
	}
}
table inet weird {
	chain ban_100.64.3.3 {
		drop
	}
	chain 2001:db8::99 {
		drop
	}
}`)
    expect(blocks).toContain('ip ? c [hook input, priority 0]: 1 x destination port')
    expect(blocks).toContain('inet weird ? [no hook]: 2 x all traffic')
    expect(out).not.toMatch(/192\.0\.2|100\.64|db8/)
  })

  const have = (tool) => spawnSync('bash', ['-c', `command -v ${tool}`]).status === 0
  it.skipIf(!have('mawk') || !have('gawk'))('prints the same under mawk and gawk', () => {
    const ruleset =
      DOCKER +
      OWN +
      `table ip x {\n\tchain INPUT {\n\t\ttype filter hook input priority filter; policy accept;\n\t\tjump u\n\t}\n\tchain u {\n\t\tip saddr 192.0.2.5 drop\n\t}\n}\n`
    const a = run(ruleset, 'mawk').out
    const b = run(ruleset, 'gawk').out
    expect(a).toContain('ip x u [no hook]')
    expect(a).toBe(b)
  })
})
