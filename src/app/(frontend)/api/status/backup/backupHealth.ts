/**
 * The off-site backup's public health summary (#1577, ops/offsite-backup.md, "The alert"). The server writes it
 * (ops/offsite-health.sh), the route beside this file answers it, and the hourly watch
 * (.github/workflows/backup-watch.yml) reads it. Only the state and when it was checked ever leave this file.
 */

/** Where ops/offsite-health.sh writes the summary: OFFSITE_PUBLIC_STATUS in ops/environment.sh (a test ties them). */
export const BACKUP_HEALTH_FILE = '/var/lib/sprecher-east-status/offsite-backup.json'

/** The states ops/offsite-health.sh writes. */
export const BACKUP_STATES = ['ok', 'failed', 'not-set-up'] as const

export type BackupHealth =
  | { state: (typeof BACKUP_STATES)[number]; checked: string }
  | { state: 'unknown' }

const UNKNOWN: BackupHealth = { state: 'unknown' }
const UTC_SECOND = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/

const isState = (value: unknown): value is (typeof BACKUP_STATES)[number] =>
  typeof value === 'string' && (BACKUP_STATES as readonly string[]).includes(value)

const isCheckedTime = (value: unknown): value is string =>
  typeof value === 'string' && UTC_SECOND.test(value) && !Number.isNaN(Date.parse(value))

/**
 * The summary rebuilt from its two known values, or `unknown` when there is no file or it holds anything else.
 * Nothing else the file might hold is passed on.
 */
export function parseBackupHealth(text: string | null): BackupHealth {
  if (text === null) return UNKNOWN
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return UNKNOWN
  }
  if (typeof value !== 'object' || value === null) return UNKNOWN
  const { state, checked } = value as Record<string, unknown>
  if (!isState(state) || !isCheckedTime(checked)) return UNKNOWN
  return { state, checked }
}
