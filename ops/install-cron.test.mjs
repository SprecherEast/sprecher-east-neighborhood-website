import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

// The cron file the deploy installs (#148, #1984): the daily backup and the weekly restore drill, both through the
// live release's `current` link.
const OPS = path.dirname(fileURLToPath(import.meta.url))
let dir = ''

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'install-cron-'))
  fs.mkdirSync(path.join(dir, 'app/current/ops'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'app/current/ops/backup.sh'), '')
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

const install = () =>
  spawnSync('bash', [path.join(OPS, 'install-cron.sh')], {
    encoding: 'utf8',
    env: {
      ...process.env,
      APP_DIR: path.join(dir, 'app'),
      CRON_FILE: path.join(dir, 'cron'),
      RESTORE_DRILL_LOG: '/var/log/drill.log',
    },
  })

describe('install-cron.sh', () => {
  it('installs the daily backup and the weekly restore drill, which writes its log root-only', () => {
    const r = install()
    expect(r.status).toBe(0)
    const cron = fs.readFileSync(path.join(dir, 'cron'), 'utf8')
    expect(cron).toMatch(/^15 8 \* \* \* root bash .*\/app\/current\/ops\/backup\.sh daily /m)
    expect(cron).toContain(
      `30 10 * * 0 root umask 077; bash ${dir}/app/current/ops/restore-drill.sh run >> /var/log/drill.log 2>&1\n`,
    )
    expect(r.stdout).toContain('restore drill weekly (Sundays 10:30 UTC)')
  })

  it('changes nothing when the live release has no backup script', () => {
    fs.rmSync(path.join(dir, 'app/current/ops/backup.sh'))
    expect(install().status).toBe(1)
    expect(fs.existsSync(path.join(dir, 'cron'))).toBe(false)
  })
})
