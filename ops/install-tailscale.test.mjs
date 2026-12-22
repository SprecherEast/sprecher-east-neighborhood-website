// ops/install-tailscale.sh (#2121): the server's own Tailscale node. `curl`, `gpg`, `apt-get`, `systemctl`,
// `tailscale` and `id` are stand-ins (no network, nothing installed, no root needed); the auth key is made up.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { OPS } from './umami-harness.mjs'

const KEY = 'tskey-auth-kFAKE1CNTRL-FAKEdoNotPrint7c1d9e'
const PINNED = fs
  .readFileSync(path.join(OPS, 'install-tailscale.sh'), 'utf8')
  .match(/SIGNING_KEY_FINGERPRINT="([0-9A-F]{40})"/)[1]

let dir
const p = (...parts) => path.join(dir, ...parts)
const log = () => (fs.existsSync(p('log')) ? fs.readFileSync(p('log'), 'utf8') : '')

function stub(name, body, file = p('bin', name)) {
  fs.writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`, { mode: 0o755 })
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'install-tailscale-'))
  fs.mkdirSync(p('bin'))
  fs.writeFileSync(p('os-release'), 'ID=ubuntu\nVERSION_CODENAME=noble\n')
  stub('id', 'echo 0')
  stub(
    'curl',
    'echo "curl $*" >> "$STUB_LOG"; [ -z "$STUB_CURL_FAILS" ] || exit 22\nwhile [ "$1" != -o ]; do shift; done; echo key > "$2"',
  )
  stub(
    'gpg',
    'printf "pub:-:4096:1:X:1:::-:::scESC:\\nfpr:::::::::%s:\\nsub:-:4096:1:Y:1::::::e:\\nfpr:::::::::SUBKEYFPR:\\n" "$STUB_FPR"',
  )
  stub(
    'apt-get',
    'echo "apt-get $*" >> "$STUB_LOG"; [ -z "$STUB_APT_FAILS" ] || exit 100\ncase "$*" in *install*) cp "$STUB_DIR/tailscale" "$STUB_DIR/bin/tailscale" ;; esac',
  )
  stub('systemctl', 'echo "systemctl $*" >> "$STUB_LOG"')
  // `tailscale` is on the PATH only once installed (by apt-get, or by the test); `up` records its arguments and
  // whether the key file it names holds the key, then makes the node run.
  stub(
    'tailscale',
    `case "$1" in
  status) if [ -e "$STUB_DIR/running" ]; then printf '{\\n  "BackendState": "Running",\\n  "Self": {\\n    "DNSName": "srv.tail-fake.ts.net."\\n  }\\n}\\n'; else printf '{\\n  "BackendState": "NeedsLogin"\\n}\\n'; fi ;;
  up) echo "tailscale $*" >> "$STUB_LOG"
      f=$(printf '%s\\n' "$@" | sed -n 's/^--auth-key=file://p'); [ -n "$f" ] && [ "$(cat "$f")" = "$EXPECT_KEY" ] && echo "key file ok, mode $(stat -c %a "$f")" >> "$STUB_LOG"
      [ -z "$STUB_UP_FAILS" ] || exit 1; touch "$STUB_DIR/running" ;;
  version) echo 1.92.5 ;;
esac`,
    p('tailscale'),
  )
})

afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

function run({ key = KEY, stdin = true, env = {} } = {}) {
  const result = spawnSync(
    'bash',
    [path.join(OPS, 'install-tailscale.sh'), ...(stdin ? ['--authkey-stdin'] : [])],
    {
      encoding: 'utf8',
      input: stdin ? key : '',
      env: {
        PATH: `${p('bin')}:${process.env.PATH}`,
        STUB_LOG: p('log'),
        STUB_DIR: dir,
        STUB_FPR: PINNED,
        EXPECT_KEY: KEY,
        OS_RELEASE: p('os-release'),
        TAILSCALE_KEYRING: p('keyrings', 'tailscale.gpg'),
        TAILSCALE_SOURCES_LIST: p('sources', 'tailscale.list'),
        TAILSCALE_WORK_PARENT: dir,
        ...env,
      },
    },
  )
  const out = result.stdout + result.stderr
  expect(out, 'the key is never printed').not.toContain(KEY)
  return { status: result.status, out }
}

const installed = () => fs.copyFileSync(p('tailscale'), p('bin', 'tailscale'))
const running = () => {
  installed()
  fs.writeFileSync(p('running'), '')
}
const leftovers = () => fs.readdirSync(dir).filter((f) => f.startsWith('tmp.'))

describe('without a key', () => {
  it('changes nothing and says the server is not on the tailnet', () => {
    const { status, out } = run({ key: '' })
    expect(status).toBe(0)
    expect(out).toMatch(/::notice title=Server::the server is not on the tailnet/)
    expect(log()).toBe('')
    expect(fs.existsSync(p('sources'))).toBe(false)
  })

  it('reports the tailnet name once the server is on it', () => {
    running()
    const { status, out } = run({ key: '' })
    expect(status).toBe(0)
    expect(out).toContain('on the tailnet as srv.tail-fake.ts.net')
    expect(out, 'the setup hint is only for the join itself').not.toContain('VPS_TAILNET_HOST')
    expect(log()).not.toContain('tailscale up')
  })
})

describe('with a key', () => {
  it('installs from the official repository with the pinned key, and joins as tag:server from a root-only file', () => {
    const { status, out } = run()
    expect(status).toBe(0)
    expect(fs.readFileSync(p('sources', 'tailscale.list'), 'utf8')).toBe(
      `deb [signed-by=${p('keyrings', 'tailscale.gpg')}] https://pkgs.tailscale.com/stable/ubuntu noble main\n`,
    )
    expect(log()).toContain('curl -fsSL --max-time 60 -o')
    expect(log()).toContain('https://pkgs.tailscale.com/stable/ubuntu/noble.noarmor.gpg')
    expect(log()).toMatch(/apt-get .* install -y -qq tailscale/)
    expect(log()).toMatch(
      /tailscale up --reset --auth-key=file:\S+ --advertise-tags=tag:server --accept-dns=false --accept-routes=false/,
    )
    expect(log()).toContain('key file ok, mode 600')
    expect(log(), 'no Tailscale SSH, no firewall or sshd change').not.toMatch(
      /--ssh|ufw|iptables|nft |sshd/,
    )
    expect(out).toContain('joined the tailnet as srv.tail-fake.ts.net (tag:server)')
    expect(out).toContain('delete the secret TS_SERVER_AUTHKEY')
    expect(leftovers(), 'the key file is removed').toEqual([])
    expect(fs.readFileSync(path.join(OPS, 'install-tailscale.sh'), 'utf8')).toMatch(
      /TAILSCALE_WORK_PARENT:-\/run\}/,
    )
  })

  it('refuses a signing key that is not the pinned one, and installs nothing', () => {
    const { status, out } = run({ env: { STUB_FPR: 'A'.repeat(40) } })
    expect(status).toBe(0)
    expect(out).toMatch(/::warning title=Server::WARNING: Tailscale: .*not Tailscale's pinned key/)
    expect(log()).not.toContain('apt-get')
    expect(fs.existsSync(p('keyrings'))).toBe(false)
  })

  it('does not reinstall when Tailscale is there, and only joins', () => {
    installed()
    const { status } = run()
    expect(status).toBe(0)
    expect(log()).not.toContain('curl')
    expect(log()).not.toContain('apt-get')
    expect(log()).toContain('tailscale up')
  })

  it('does not use the key again once the server is on the tailnet, and asks for the secret to go', () => {
    running()
    const { status, out } = run()
    expect(status).toBe(0)
    expect(log()).not.toContain('tailscale up')
    expect(out).toMatch(/::warning title=Server::.*was not used; delete that secret/)
  })

  it.each([
    ['not an auth key', 'hunter2', /not a Tailscale auth key/],
    ['an OAuth client secret', 'tskey-client-kFAKE-abcdefghijkl', /not a Tailscale auth key/],
  ])('refuses %s without printing it', (_name, key, message) => {
    const { status, out } = run({ key })
    expect(status).toBe(0)
    expect(out).toMatch(message)
    expect(out).not.toContain(key)
    expect(log()).toBe('')
  })

  it('warns and leaves no key file when the join fails', () => {
    const { status, out } = run({ env: { STUB_UP_FAILS: '1' } })
    expect(status).toBe(0)
    expect(out).toMatch(/WARNING: Tailscale: the server could not join the tailnet/)
    expect(leftovers()).toEqual([])
  })

  it('warns when the download fails, and changes nothing', () => {
    const { status, out } = run({ env: { STUB_CURL_FAILS: '1' } })
    expect(status).toBe(0)
    expect(out).toMatch(/signing key could not be downloaded/)
    expect(fs.existsSync(p('keyrings'))).toBe(false)
  })

  it('supports Ubuntu only', () => {
    fs.writeFileSync(p('os-release'), 'ID=debian\nVERSION_CODENAME=bookworm\n')
    const { status, out } = run()
    expect(status).toBe(0)
    expect(out).toMatch(/Ubuntu only/)
    expect(log()).toBe('')
  })

  it('must run as root', () => {
    stub('id', 'echo 1000')
    const { out } = run()
    expect(out).toMatch(/must run as root/)
    expect(log()).toBe('')
  })
})
