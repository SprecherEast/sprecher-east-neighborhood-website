// ops/offsite-health.sh (#1577): the public two-value summary of the off-site backup's health that
// /api/status/backup answers and the hourly watch (.github/workflows/backup-watch.yml) reads. The check itself is
// offsite-backup.sh's (tested in offsite-backup.test.mjs); these tests cover what reaches the public file.
import { spawn } from 'node:child_process'
import fs from 'node:fs'

import { describe, expect, it } from 'vitest'

import { isCheckedTime } from '../src/platform/lib/offsiteBackupSummary.js'
import { setUpOffsiteHarness } from './offsite-harness.mjs'

const h = setUpOffsiteHarness()
const NAME = 'sprecher-east-2026-12-13T0815Z.tar.gz.cms'
const summaryFile = () => h.p('public/offsite-backup.json')
const summary = () => JSON.parse(fs.readFileSync(summaryFile(), 'utf8'))
const mode = (file) => (fs.statSync(file).mode & 0o777).toString(8)
const health = (env = {}) => h.run('offsite-health.sh', [], env)
/** Runs the script the way its cron lines do, under `umask 077`; resolves to its exit status. */
const healthUnderCronUmask = () =>
  new Promise((resolve) => {
    const script = h.p('code/ops/offsite-health.sh')
    const child = spawn('bash', ['-c', 'umask 077; exec bash "$0"', script], {
      env: h.env(),
      stdio: 'ignore',
    })
    child.on('close', resolve)
  })

describe('offsite-health.sh', () => {
  it('writes ok and the time of the check when the check passes, and passes its output through', async () => {
    h.putRemote(NAME, 'x', 1)
    const before = Date.now()
    const { code, out } = await health()
    expect(code).toBe(0)
    expect(out).toContain('off-site backup ok')
    expect(Object.keys(summary()).sort()).toEqual(['checked', 'state'])
    expect(summary().state).toBe('ok')
    const checked = Date.parse(summary().checked)
    expect(isCheckedTime(summary().checked)).toBe(true)
    expect(checked).toBeGreaterThanOrEqual(Math.floor(before / 1000) * 1000)
    expect(checked).toBeLessThanOrEqual(Date.now())
  })

  it('writes failed for a copy older than the limit, and names neither the copy nor the reason', async () => {
    h.putRemote(NAME, 'x', 10)
    const { code, out } = await health()
    expect(code).toBe(1)
    expect(out).toContain('days old')
    expect(summary().state).toBe('failed')
    const text = fs.readFileSync(summaryFile(), 'utf8')
    expect(text).not.toContain('sprecher-east-')
    expect(text).not.toContain('days')
  })

  it('writes failed when the last weekly run failed', async () => {
    h.putRemote(NAME, 'x', 1)
    fs.writeFileSync(h.p('backups/offsite-status'), 'result=failed\ntime=x\ndetail=upload failed\n')
    expect((await health()).code).toBe(1)
    expect(summary().state).toBe('failed')
  })

  it('writes failed when Drive cannot be listed', async () => {
    h.putRemote(NAME, 'x', 1)
    expect((await health({ MOCK_FAIL: 'lsf' })).code).toBe(1)
    expect(summary().state).toBe('failed')
  })

  it('writes failed when the check runs out of time', async () => {
    h.putRemote(NAME, 'x', 1)
    const { code } = await health({ MOCK_HANG: 'lsf', OFFSITE_CHECK_TOTAL_SECONDS: '2' })
    expect(code).not.toBe(0)
    expect(summary().state).toBe('failed')
  }, 20000)

  it('writes the state the installer names without checking: not-set-up or failed', async () => {
    h.putRemote(NAME, 'x', 1)
    expect((await h.run('offsite-health.sh', ['not-set-up'])).code).toBe(78)
    expect(summary().state).toBe('not-set-up')
    expect((await h.run('offsite-health.sh', ['failed'])).code).toBe(1)
    expect(summary().state).toBe('failed')
  })

  it('writes not-set-up when there is no credential', async () => {
    fs.rmSync(h.p('etc/offsite-rclone.conf'))
    expect((await health()).code).toBe(78)
    expect(summary().state).toBe('not-set-up')
  })

  it('makes the file readable by everyone and writable only by its owner, in a folder anyone can enter, under the cron umask 077', async () => {
    h.putRemote(NAME, 'x', 1)
    expect(await healthUnderCronUmask()).toBe(0)
    expect(mode(summaryFile())).toBe('644')
    expect(mode(h.p('public'))).toBe('755')
  })

  it('replaces an earlier summary whole and leaves no temporary file beside it', async () => {
    fs.mkdirSync(h.p('public'), { recursive: true })
    fs.writeFileSync(summaryFile(), '{"state":"ok","checked":"2026-01-01T00:00:00Z"}\n')
    h.putRemote(NAME, 'x', 10)
    await health()
    expect(summary().state).toBe('failed')
    expect(fs.readdirSync(h.p('public'))).toEqual(['offsite-backup.json'])
  })
})
