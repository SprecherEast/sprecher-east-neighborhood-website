// Which way the deploy's `ssh vps` goes (#2121): over the tailnet once the Tailscale variables are all set and the
// runner joined it, otherwise over the public address exactly as before. A missing variable must keep today's path.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ssh-route.sh')
const ALL = {
  TAILNET_HOST: 'vps.example-tailnet.ts.net',
  TS_CLIENT_ID: 'fake-client-id',
  TS_AUDIENCE: 'api.tailscale.com/fake-client-id',
}

/** Runs the script; returns its exit status, its log and what it wrote to GITHUB_OUTPUT. */
function run(mode, env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssh-route-'))
  const out = path.join(dir, 'output')
  fs.writeFileSync(out, '')
  const result = spawnSync('bash', [SCRIPT, mode], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, GITHUB_OUTPUT: out, ...env },
  })
  const outputs = Object.fromEntries(
    fs
      .readFileSync(out, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => line.split('=')),
  )
  fs.rmSync(dir, { recursive: true, force: true })
  return { status: result.status, log: result.stdout + result.stderr, outputs }
}

describe('plan: whether the runner joins the tailnet', () => {
  it('does not join, silently, when no Tailscale value is set (previews, and production before setup)', () => {
    const { status, log, outputs } = run('plan')
    expect(status).toBe(0)
    expect(outputs.join).toBe('false')
    expect(log).not.toContain('::warning')
    expect(log).not.toContain('::error')
  })

  it.each(Object.keys(ALL))('does not join, with a warning, when only %s is missing', (missing) => {
    const { status, log, outputs } = run('plan', { ...ALL, [missing]: '' })
    expect(status).toBe(0)
    expect(outputs.join).toBe('false')
    expect(log).toMatch(/::warning title=Tailscale::.*public address/)
  })

  it("warns without naming one job's variables, since the deploy and the preview sweep read different ones (#2242)", () => {
    // the sweep once the server's tailnet name is set, before its own identity is
    const { outputs, log } = run('plan', { TAILNET_HOST: ALL.TAILNET_HOST })
    expect(outputs.join).toBe('false')
    expect(log).toMatch(/::warning title=Tailscale::.*public address/)
    expect(log).not.toMatch(/TS_OAUTH_CLIENT_ID|TS_AUDIENCE|TS_PREVIEW_/)
    // but says what is missing, so a half-done setup is found from the log
    expect(log).toContain(
      "missing the federated identity's client ID and the federated identity's audience",
    )
    expect(log).not.toContain('missing the tailnet host')
  })

  it('joins when every value is set', () => {
    const { status, outputs } = run('plan', ALL)
    expect(status).toBe(0)
    expect(outputs.join).toBe('true')
  })

  it.each(['100.101.102.103', 'vps', 'vps.tail1234.ts.net'])(
    'accepts the tailnet name %s',
    (name) => {
      expect(run('plan', { ...ALL, TAILNET_HOST: name }).outputs.join).toBe('true')
    },
  )

  it.each(['-oProxyCommand=x', 'vps;id', 'vps name', 'a..b/c', '.vps'])(
    'refuses the tailnet name %j, so nothing odd reaches the ssh config',
    (name) => {
      const { status, log, outputs } = run('plan', { ...ALL, TAILNET_HOST: name })
      expect(status).toBe(0)
      expect(outputs.join).toBe('false')
      expect(log).toMatch(/::warning title=Tailscale::.*not a host name/)
      expect(log).not.toContain(name) // a refused value is never echoed
    },
  )
})

describe('pick: the route ssh takes', () => {
  // The tailnet host stands in as 127.0.0.1: one port that accepts a connection (sshd answering over the tailnet), and
  // one nothing listens on (the access rules not letting tag:ci through, or sshd not answering there).
  let server
  let openPort
  let closedPort
  beforeAll(async () => {
    server = net.createServer((socket) => socket.end())
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    openPort = server.address().port
    const probe = net.createServer()
    await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve))
    closedPort = probe.address().port
    await new Promise((resolve) => probe.close(resolve))
  })
  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve))
  })
  const joined = (port) => ({
    ...ALL,
    TAILNET_HOST: '127.0.0.1',
    PORT: String(port),
    CONNECT_SECONDS: '2',
    JOIN: 'true',
    JOINED: 'success',
  })

  it('takes the public address when the plan did not join', () => {
    const { status, log, outputs } = run('pick', { JOIN: 'false', JOINED: 'skipped' })
    expect(status).toBe(0)
    expect(outputs.route).toBe('public')
    expect(log).not.toContain('::warning')
  })

  it('takes the tailnet when the runner joined and the SSH port answers there, and names the host in a notice', () => {
    const { status, log, outputs } = run('pick', joined(openPort))
    expect(status).toBe(0)
    expect(outputs.route).toBe('tailnet')
    expect(log).toContain('::notice title=SSH::over the tailnet to 127.0.0.1')
  })

  it('falls back to the public address with a warning when the join passed but the SSH port gives no answer', () => {
    const { status, log, outputs } = run('pick', joined(closedPort))
    expect(status).toBe(0)
    expect(outputs.route).toBe('public')
    expect(log).toMatch(
      /::warning title=Tailscale::.*no answer on its SSH port over the tailnet.*public address/,
    )
    expect(log).not.toContain('::notice')
    expect(log).toContain('allow tag:ci to that port')
  })

  it('names the tag the runner joined as when the SSH port gives no answer (#2242)', () => {
    const { log } = run('pick', { ...joined(closedPort), TS_TAG: 'tag:ci-preview' })
    expect(log).toContain('allow tag:ci-preview to that port')
  })

  it.each(['failure', 'cancelled', ''])(
    'falls back to the public address with a warning when the join ended %j',
    (outcome) => {
      const { status, log, outputs } = run('pick', { ...ALL, JOIN: 'true', JOINED: outcome })
      expect(status).toBe(0)
      expect(outputs.route).toBe('public')
      expect(log).toMatch(/::warning title=Tailscale::.*public address/)
    },
  )
})

it('refuses an unknown mode', () => {
  expect(run('other').status).toBe(2)
})
