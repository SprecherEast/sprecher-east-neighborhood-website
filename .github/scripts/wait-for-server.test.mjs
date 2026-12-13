// The vps-ssh action's wait for the server (#1825): it tries the SSH port with growing waits, and
// when the server never answers it names the runner's address and whether the web port answers.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'wait-for-server.sh')

let dir
let server
let openPort
let closedPort

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wait-for-server-'))
  // Stand-ins: `sleep` records each wait instead of waiting; `curl` answers the address lookup with
  // $FAKE_ADDRESS and the web check with $FAKE_WEB_CODE.
  fs.writeFileSync(path.join(dir, 'sleep'), '#!/usr/bin/env bash\necho "$1" >> "$SLEEPS"\n', {
    mode: 0o755,
  })
  fs.writeFileSync(
    path.join(dir, 'curl'),
    `#!/usr/bin/env bash
case "$*" in
  *http_code*) printf '%s' "$FAKE_WEB_CODE" ;;
  *) printf '%s' "$FAKE_ADDRESS" ;;
esac
`,
    { mode: 0o755 },
  )
  // `timeout` gives no answer for the first $FAKE_SILENT_TRIES connections, then runs the real one.
  const realTimeout = spawnSync('bash', ['-c', 'command -v timeout'], {
    encoding: 'utf8',
  }).stdout.trim()
  fs.writeFileSync(
    path.join(dir, 'timeout'),
    `#!/usr/bin/env bash
if [ -n "\${FAKE_SILENT_TRIES:-}" ]; then
  n=$(( $(cat "$SLEEPS.tries" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$SLEEPS.tries"
  [ "$n" -gt "$FAKE_SILENT_TRIES" ] || exit 124
fi
exec ${realTimeout} "$@"
`,
    { mode: 0o755 },
  )
  server = net.createServer((socket) => socket.end())
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  openPort = server.address().port
  // A port nothing listens on: the connection is refused, which the script counts as no answer too.
  const probe = net.createServer()
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve))
  closedPort = probe.address().port
  await new Promise((resolve) => probe.close(resolve))
})

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve))
  fs.rmSync(dir, { recursive: true, force: true })
})

function run(env) {
  const sleeps = path.join(dir, `sleeps-${Math.random()}`)
  const output = path.join(dir, `output-${Math.random()}`)
  fs.writeFileSync(sleeps, '')
  fs.writeFileSync(output, '')
  const result = spawnSync('bash', [SCRIPT], {
    encoding: 'utf8',
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      HOST: '127.0.0.1',
      CONNECT_SECONDS: '2',
      FAKE_ADDRESS: '203.0.113.7',
      FAKE_WEB_CODE: '000',
      SLEEPS: sleeps,
      GITHUB_OUTPUT: output,
      ...env,
    },
  })
  return {
    ...result,
    sleeps: fs.readFileSync(sleeps, 'utf8').split('\n').filter(Boolean),
    output: fs.readFileSync(output, 'utf8'),
  }
}

describe('wait-for-server.sh', () => {
  it('passes at once when the server answers, without waiting', () => {
    const r = run({ PORT: String(openPort), TRIES: '5' })
    expect(r.status).toBe(0)
    expect(r.output).toBe('reachable=true\n')
    expect(r.sleeps).toEqual([])
    expect(r.stdout).not.toContain('::')
  })

  it('tries as often as asked, with growing waits and the last one repeated', () => {
    const r = run({ PORT: String(closedPort), TRIES: '6', WAITS: '15 30 60' })
    expect(r.status).toBe(1)
    expect(r.sleeps).toEqual(['15', '30', '60', '60', '60'])
    expect(r.stdout.match(/no answer on try \d of 6/g)).toHaveLength(6)
  })

  it('makes one try and no wait by default', () => {
    const r = run({ PORT: String(closedPort) })
    expect(r.status).toBe(1)
    expect(r.sleeps).toEqual([])
  })

  it("names the runner's address and that the web port was silent when it gives up", () => {
    const r = run({ PORT: String(closedPort), TRIES: '2' })
    expect(r.output).toBe('reachable=false\n')
    expect(r.stdout).toMatch(/::error title=SSH::.*2 tries/)
    expect(r.stdout).toContain('Runner address: 203.0.113.7.')
    expect(r.stdout).toContain('The web port from this runner: no answer.')
  })

  it('says when the web port answered, so a block on SSH alone shows', () => {
    const r = run({ PORT: String(closedPort), FAKE_WEB_CODE: '308' })
    expect(r.stdout).toContain('The web port from this runner: answered 308.')
  })

  it('prints no address but a plain IP address, whatever the lookup returns', () => {
    const r = run({ PORT: String(closedPort), FAKE_ADDRESS: '<html>::error::x</html>' })
    expect(r.stdout).toContain('Runner address: unknown.')
    expect(r.stdout).not.toContain('<html>')
  })

  it('refuses a try count that is not a small number', () => {
    expect(run({ PORT: String(openPort), TRIES: '0' }).status).toBe(2)
    expect(run({ PORT: String(openPort), TRIES: 'x' }).status).toBe(2)
  })

  it('says on which try the server answered when it took more than one', () => {
    const r = run({ PORT: String(openPort), TRIES: '5', FAKE_SILENT_TRIES: '2' })
    expect(r.status).toBe(0)
    expect(r.sleeps).toEqual(['15', '30'])
    expect(r.output).toContain('reachable=true')
    expect(r.stdout).toContain('::notice title=SSH::the server answered on try 3 of 5')
  })

  it('refuses a port that is not a number, and says nothing about reaching the server', () => {
    const r = run({ PORT: '22; echo', TRIES: '2' })
    expect(r.status).toBe(2)
    expect(r.output).toBe('')
  })
})
