import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createClient } from '@libsql/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

// The restore drill (#1984) against a server-shaped folder tree: a release whose `next` is a small fake site and whose
// `payload` is a stub, a real SQLite database in a real archive, and the real scripts from this folder.
const OPS = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.dirname(OPS)
const BUILD = 'build-abc'
const MEDIA = Buffer.from('fake jpeg bytes')

let dir = ''
const p = (...parts) => path.join(dir, ...parts)
const write = (file, text, mode) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text, { mode })
}

const freePort = () =>
  new Promise((resolve) => {
    const server = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })

// The fake site: what Payload's REST API and the pages answer, from the folder it is started in. It writes what it saw
// (its settings, and whether a settings file sits anywhere near it) to seen.json, outside the scratch folder.
function fakeNext(seenFile, flags) {
  return `#!/usr/bin/env node
const fs = require('fs'), http = require('http'), path = require('path')
const args = process.argv.slice(2)
const port = Number(args[args.indexOf('-p') + 1])
const app = args[1]
const backup = path.join(app, '..', 'backup')
fs.writeFileSync(${JSON.stringify(seenFile)}, JSON.stringify({
  args, cwd: process.cwd(), env: process.env,
  settingsFiles: [path.join(app, '.env.local'), path.join(backup, 'env.local')].filter((f) => fs.existsSync(f)),
}))
const flag = (n) => fs.existsSync(path.join(${JSON.stringify(flags)}, n))
if (flag('next-dies')) process.exit(1)
const media = null
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)) }
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  if (url.pathname === '/api/version') return send(res, 200, { buildId: '${BUILD}' })
  if (url.pathname === '/' || url.pathname === '/admin/login') return send(res, 200, 'ok', 'text/html')
  if (url.pathname === '/api/posts') return send(res, 200, { docs: flag('no-posts') ? [] : [{ slug: 'secret-post-slug' }], totalDocs: 3 })
  if (url.pathname === '/api/events') return send(res, 200, { docs: [{ slug: 'an-event' }], totalDocs: 2 })
  if (url.pathname === '/posts/secret-post-slug' || url.pathname === '/events/an-event') return send(res, 200, 'ok', 'text/html')
  if (url.pathname === '/api/media') return send(res, 200, { docs: media ?? [{ filename: 'photo.jpg', filesize: ${MEDIA.length}, url: '/api/media/file/photo.jpg', sizes: { thumbnail: { filename: 'photo-thumb.jpg', filesize: 5 } } }] })
  if (url.pathname.startsWith('/api/media/file/')) {
    const file = path.join(app, 'public', 'media', path.basename(url.pathname))
    return fs.existsSync(file) ? send(res, 200, fs.readFileSync(file), 'image/jpeg') : send(res, 404, 'no')
  }
  send(res, 404, 'not found', 'text/html')
}).listen(port, '127.0.0.1')
`
}

async function makeArchive({
  name = 'sprecher-east-2026-12-13T0815Z.tar.gz',
  media = true,
  env = true,
  corrupt = false,
} = {}) {
  const src = p('archive-src')
  fs.rmSync(src, { recursive: true, force: true })
  fs.mkdirSync(src, { recursive: true })
  if (corrupt) {
    fs.writeFileSync(
      path.join(src, 'payload.db'),
      'this is not a database, just text that SQLite will refuse',
    )
  } else {
    const db = createClient({ url: `file:${path.join(src, 'payload.db')}` })
    await db.execute('CREATE TABLE posts (slug TEXT)')
    await db.execute("INSERT INTO posts VALUES ('secret-post-slug')")
    db.close()
  }
  const members = ['payload.db']
  if (env) {
    fs.writeFileSync(
      path.join(src, 'env.local'),
      'PAYLOAD_SECRET=production-secret-value\nSMTP_HOST=smtp.example.org\n',
    )
    members.push('env.local')
  }
  if (media) {
    write(path.join(src, 'media', 'photo.jpg'), MEDIA)
    write(path.join(src, 'media', 'photo-thumb.jpg'), 'thumb')
    members.push('media')
  }
  fs.mkdirSync(p('backups/daily'), { recursive: true })
  const out = spawnSync('tar', ['-czf', p('backups/daily', name), '-C', src, ...members])
  expect(out.status).toBe(0)
}

let port = 0
beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'restore-drill-'))
  port = await freePort()
  const release = p('app/releases/r1')
  write(path.join(release, '.next/BUILD_ID'), BUILD)
  write(path.join(release, '.next/server/page.js'), 'built page')
  write(path.join(release, '.next/cache/fetch'), 'production cache')
  write(path.join(release, 'package.json'), '{}')
  write(path.join(release, 'public/logo.svg'), '<svg/>')
  write(path.join(release, 'node_modules/.bin/next'), fakeNext(p('seen.json'), p('flags')), 0o755)
  write(
    path.join(release, 'node_modules/.bin/payload'),
    `#!/usr/bin/env bash\necho "payload $* in $PWD db=$DATABASE_URI" >> ${p('payload.log')}\n[ ! -e ${p('flags/migrate-fails')} ]\n`,
    0o755,
  )
  fs.mkdirSync(path.join(release, 'node_modules/@libsql'), { recursive: true })
  for (const m of fs.readdirSync(path.join(REPO, 'node_modules/@libsql')))
    fs.symlinkSync(
      path.join(REPO, 'node_modules/@libsql', m),
      path.join(release, 'node_modules/@libsql', m),
    )
  // What the release links on the server: production's settings, data and media, which the drill must never use.
  write(
    p('app/.env.local'),
    'NEXT_PUBLIC_SERVER_URL=https://sprechereast.com\nPAYLOAD_SECRET=production-secret-value\n',
  )
  write(p('app/public/media/photo.jpg'), 'production media')
  fs.symlinkSync(p('app/.env.local'), path.join(release, '.env.local'))
  fs.symlinkSync(p('app/public/media'), path.join(release, 'public/media'))
  fs.symlinkSync('releases/r1', p('app/current'))
  write(p('meminfo'), 'MemTotal: 4000000 kB\nMemAvailable: 3000000 kB\n')
})

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

function run(mode = 'run', extra = {}, flags = []) {
  fs.rmSync(p('flags'), { recursive: true, force: true })
  for (const f of flags) write(p('flags', f), '')
  return new Promise((resolve) => {
    const child = spawn('bash', [path.join(OPS, 'restore-drill.sh'), mode], {
      env: {
        ...process.env,
        APP_DIR: p('app'),
        BACKUP_ROOT: p('backups'),
        RESTORE_DRILL_DIR: p('scratch'),
        RESTORE_DRILL_PORT: String(port),
        RESTORE_DRILL_LOG: p('drill.log'),
        RESTORE_DRILL_UP_SECONDS: '10',
        PREVIEW_FREE_FLOOR_KB: '1',
        MEMINFO: p('meminfo'),
        ...extra,
      },
    })
    let out = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (out += d))
    child.on('close', (code) => resolve({ code, out }))
  })
}

const status = () => fs.readFileSync(p('backups/restore-drill-status'), 'utf8')
const seen = () => JSON.parse(fs.readFileSync(p('seen.json'), 'utf8'))
const scratchLeft = () => (fs.existsSync(p('scratch')) ? fs.readdirSync(p('scratch')) : [])
const listening = () =>
  new Promise((resolve) => {
    const socket = net.connect(port, '127.0.0.1')
    socket.on('connect', () => (socket.destroy(), resolve(true)))
    socket.on('error', () => resolve(false))
  })

describe('restore-drill.sh', () => {
  it('restores the newest archive, checks the site and media, records the result and leaves nothing behind', async () => {
    await makeArchive({ name: 'sprecher-east-2026-12-12T0815Z.tar.gz' })
    await makeArchive()
    write(
      p('backups/offsite-status'),
      'result=ok\nfile=sprecher-east-2026-12-13T0815Z.tar.gz.cms\n',
    )
    const { code, out } = await run()
    expect(out).toContain(
      '::notice title=Server::restore drill ok (sprecher-east-2026-12-13T0815Z.tar.gz)',
    )
    expect(code).toBe(0)
    expect(out).toContain('3 posts and 2 events published')
    expect(out).toContain('2 media files for 1 records, all in the backup')
    expect(out).toContain('a served media file matches the backup byte for byte')
    expect(out).toContain('sealed from this same archive')
    expect(out).not.toContain('secret-post-slug')
    expect(status()).toMatch(/^result=ok$/m)
    expect(status()).toMatch(/^archive=sprecher-east-2026-12-13T0815Z\.tar\.gz$/m)
    expect(scratchLeft()).toEqual([])
    expect(await listening()).toBe(false)
    // The migrations ran in the scratch app on the scratch database.
    expect(fs.readFileSync(p('payload.log'), 'utf8')).toMatch(
      /^payload migrate in .*\/scratch\/run\.[^/]+\/app db=file:.*\/scratch\/run\.[^/]+\/backup\/payload\.db$/m,
    )
  })

  it('starts the app with throwaway settings, on loopback, with no settings file and its own build copy', async () => {
    await makeArchive()
    const { code } = await run()
    expect(code).toBe(0)
    const s = seen()
    expect(s.settingsFiles).toEqual([])
    expect(s.args).toEqual([
      'start',
      expect.stringMatching(/\/scratch\/run\.[^/]+\/app$/),
      '-H',
      '127.0.0.1',
      '-p',
      String(port),
    ])
    expect(s.env.SMTP_HOST).toBe('')
    expect(s.env.PAYLOAD_SECRET).toMatch(/^[A-Za-z0-9+/=_-]{20,}$/)
    expect(JSON.stringify(s.env)).not.toContain('production-secret-value')
    expect(s.env.DATABASE_URI).toMatch(/\/scratch\/run\.[^/]+\/backup\/payload\.db$/)
    expect(s.env.NEXT_PUBLIC_SERVER_URL).toBe('https://sprechereast.com')
    expect(s.env.STUB_LOG).toBeUndefined()
    // Production's build cache was never shared or touched.
    expect(fs.readFileSync(p('app/releases/r1/.next/cache/fetch'), 'utf8')).toBe('production cache')
  })

  it('fails, records it and cleans up when a media file is missing from the archive', async () => {
    await makeArchive({ media: false })
    const { code, out } = await run()
    expect(code).toBe(1)
    expect(out).toContain('::error title=Server::ERROR: restore drill failed')
    expect(status()).toMatch(/^result=failed$/m)
    expect(scratchLeft()).toEqual([])
    expect(await listening()).toBe(false)
  })

  it('fails when the backup has no published post', async () => {
    await makeArchive()
    const { code, out } = await run('run', {}, ['no-posts'])
    expect(code).toBe(1)
    expect(out).toContain('the backup has no published post')
  })

  it('fails when the restored site does not answer, and stops it', async () => {
    await makeArchive()
    const { code, out } = await run('run', { RESTORE_DRILL_UP_SECONDS: '3' }, ['next-dies'])
    expect(code).toBe(1)
    expect(out).toContain('did not answer with its build within 3 s')
    expect(scratchLeft()).toEqual([])
  })

  it('fails when the migrations fail, before starting the app', async () => {
    await makeArchive()
    const { code, out } = await run('run', {}, ['migrate-fails'])
    expect(code).toBe(1)
    expect(out).toContain("the release's migrations did not run")
    expect(fs.existsSync(p('seen.json'))).toBe(false)
  })

  it('fails when the database copy is damaged', async () => {
    await makeArchive({ corrupt: true })
    const { code, out } = await run()
    expect(code).toBe(1)
    expect(out).toContain("failed SQLite's integrity check")
    expect(scratchLeft()).toEqual([])
  })

  it('does not run, and records nothing, with too little memory or no archive', async () => {
    expect((await run()).code).toBe(75)
    await makeArchive()
    write(p('meminfo'), 'MemAvailable: 100000 kB\n')
    const { code, out } = await run()
    expect(code).toBe(75)
    expect(out).toContain('::warning title=Server::WARNING: restore drill not run')
    expect(fs.existsSync(p('backups/restore-drill-status'))).toBe(false)
  })

  it('in a deploy, runs once when there is no result yet, then only reports, and always exits 0', async () => {
    await makeArchive()
    const first = await run('deploy', {}, ['migrate-fails'])
    expect(first.code).toBe(0)
    expect(first.out).toContain('restore drill failed')
    const second = await run('deploy')
    expect(second.code).toBe(0)
    expect(second.out).toContain('::warning title=Server::WARNING: the last restore drill')
    expect(fs.readFileSync(p('payload.log'), 'utf8').match(/migrate/g)).toHaveLength(1)

    write(
      p('backups/restore-drill-status'),
      `result=ok\ntime=${new Date().toISOString().slice(0, 19)}Z\narchive=a.tar.gz\ndetail=fine\n`,
    )
    expect((await run('deploy')).out).toContain(
      '::notice title=Server::restore drill ok 0 days ago (a.tar.gz): fine',
    )
    write(
      p('backups/restore-drill-status'),
      'result=ok\ntime=2020-01-01T00:00:00Z\narchive=a.tar.gz\ndetail=fine\n',
    )
    expect((await run('deploy')).out).toContain(
      '::warning title=Server::WARNING: the last restore drill passed but is',
    )
  })

  it('refuses an unknown mode', async () => {
    expect((await run('weekly')).code).toBe(2)
  })
})
