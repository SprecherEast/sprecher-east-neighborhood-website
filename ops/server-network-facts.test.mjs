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
function run(ruleset) {
  const bin = path.join(dir, 'bin')
  fs.rmSync(bin, { recursive: true, force: true })
  fs.mkdirSync(bin, { recursive: true })
  for (const tool of [
    'bash',
    'grep',
    'sed',
    'awk',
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
      "nftables could drop a runner's whole address: yes, 3 input or prerouting block rules match a source address or set",
    )
  })

  it('says no when only Docker and port rules exist, and none drops by default on input', () => {
    const { blocks } = run(DOCKER)
    expect(blocks).toContain(
      'whole address: no, no input or prerouting block rule matches a source address',
    )
  })

  it('names a drop policy on an input chain that has no source rule', () => {
    const { blocks } = run(
      'table inet f {\n\tchain input {\n\t\ttype filter hook input priority filter; policy drop;\n\t\ttcp dport 22 accept\n\t}\n}\n',
    )
    expect(blocks).toContain('inet f input [hook input, priority filter]: drop policy')
    expect(blocks).toContain('whole address: only by default: 1 input or prerouting chains drop')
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
