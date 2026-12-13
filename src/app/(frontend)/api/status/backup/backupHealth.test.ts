import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { BACKUP_STATES } from '@/platform/lib/offsiteBackupSummary'

import { BACKUP_HEALTH_FILE, parseBackupHealth } from './backupHealth'

const ROOT = path.resolve(__dirname, '../../../../../..')
const CHECKED = '2026-12-13T18:01:00Z'

describe('parseBackupHealth', () => {
  it.each(BACKUP_STATES)('passes on the state %s and when it was checked', (state) => {
    expect(parseBackupHealth(JSON.stringify({ state, checked: CHECKED }))).toEqual({
      state,
      checked: CHECKED,
    })
  })

  it('passes on nothing but the two values', () => {
    const text = JSON.stringify({ state: 'ok', checked: CHECKED, file: 'sprecher-east-x.cms' })
    expect(parseBackupHealth(text)).toEqual({ state: 'ok', checked: CHECKED })
  })

  it.each([
    ['no file', null],
    ['an empty file', ''],
    ['text that is not JSON', 'state=ok'],
    ['a list', '[]'],
    ['an unknown state', JSON.stringify({ state: 'fine', checked: CHECKED })],
    ['no time', JSON.stringify({ state: 'ok' })],
    ['a time in another form', JSON.stringify({ state: 'ok', checked: '13 Dec 2026' })],
    ['a time that is no date', JSON.stringify({ state: 'ok', checked: '2026-13-45T99:00:00Z' })],
    ['a day the month lacks', JSON.stringify({ state: 'ok', checked: '2026-02-30T00:00:00Z' })],
  ])('calls %s unknown', (_, text) => {
    expect(parseBackupHealth(text)).toEqual({ state: 'unknown' })
  })
})

describe('BACKUP_HEALTH_FILE', () => {
  it('is the file ops/offsite-health.sh writes (OFFSITE_PUBLIC_STATUS in ops/environment.sh)', () => {
    const environment = fs.readFileSync(path.join(ROOT, 'ops/environment.sh'), 'utf8')
    expect(environment).toContain(
      `OFFSITE_PUBLIC_STATUS="\${OFFSITE_PUBLIC_STATUS:-${BACKUP_HEALTH_FILE}}"`,
    )
  })
})
