// ops/build-map-page.sh (#1463): the system map page's build that serves a pull request preview. `npm` is a
// stand-in that writes what `npm run knowledge:page` writes (or fails, or takes too long); the real build is
// tested in scripts/knowledge-map. The rules it shares with the other optional builds (optional or required,
// nothing left behind, a folder inside the release) are in optional-build-lib.sh and tested in
// build-showcase.test.mjs.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { OPS } from './umami-harness.mjs'

let dir = ''
const p = (...parts) => path.join(dir, 'release', ...parts)

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'build-map-page-'))
  fs.mkdirSync(p(), { recursive: true })
  fs.mkdirSync(path.join(dir, 'bin'))
  // `npm run knowledge:page -- --out <file>`: writes the file it is given unless STUB_NPM says otherwise
  fs.writeFileSync(
    path.join(dir, 'bin/npm'),
    [
      '#!/usr/bin/env bash',
      'echo "npm $*" >> "$STUB_LOG"',
      '[ "$STUB_NPM" != slow ] || sleep 20',
      'out="$5"',
      'mkdir -p "$(dirname "$out")"',
      '[ "$STUB_NPM" = writes-nothing ] || echo "<html>map</html>" > "$out"',
      '[ "$STUB_NPM" = fail ] && exit 3',
      'exit 0',
      '',
    ].join('\n'),
    { mode: 0o755 },
  )
  fs.writeFileSync(path.join(dir, 'log'), '')
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

const build = (args, env = {}) =>
  new Promise((resolve) => {
    const child = spawn('bash', [path.join(OPS, 'build-map-page.sh'), ...args], {
      cwd: p(),
      env: {
        PATH: `${path.join(dir, 'bin')}:${process.env.PATH}`,
        STUB_LOG: path.join(dir, 'log'),
        ...env,
      },
    })
    let out = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (out += d))
    child.on('close', (code) => resolve({ code, out }))
  })
const exists = (...parts) => fs.existsSync(p(...parts))

describe('build-map-page.sh', () => {
  it('runs the repo’s own script, writes the page where the build looks for it and moves it into the folder', async () => {
    const { code, out } = await build(['public/system-map', 'no'])
    expect(code, out).toBe(0)
    expect(fs.readFileSync(path.join(dir, 'log'), 'utf8')).toBe(
      'npm run knowledge:page -- --out developer/.map-out/index.html\n',
    )
    expect(fs.readFileSync(p('public/system-map/index.html'), 'utf8')).toContain('map')
    expect(exists('developer/.map-out')).toBe(false)
    expect(out).toContain('built into public/system-map')
  })

  it('when optional, only warns if the build fails, and leaves nothing behind', async () => {
    for (const env of [{ STUB_NPM: 'fail' }, { STUB_NPM: 'writes-nothing' }]) {
      const { code, out } = await build(['public/system-map', 'yes'], env)
      expect(code, out).toBe(0)
      expect(out).toContain('::warning title=System map::')
      expect(exists('public/system-map')).toBe(false)
      expect(exists('developer/.map-out')).toBe(false)
    }
  })

  it('when required, fails the build that fails', async () => {
    const { code, out } = await build(['public/system-map', 'no'], { STUB_NPM: 'fail' })
    expect(code).toBe(1)
    expect(out).toContain('::error title=System map::')
  })

  it('stops a build that takes longer than MAP_SECONDS', async () => {
    const { code } = await build(['public/system-map', 'yes'], {
      STUB_NPM: 'slow',
      MAP_SECONDS: '1',
    })
    expect(code).toBe(0)
    expect(exists('public/system-map')).toBe(false)
  })
})
