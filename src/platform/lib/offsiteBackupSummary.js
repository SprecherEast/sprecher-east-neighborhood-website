// The off-site backup's public health summary (#1577, ops/offsite-backup.md, "The alert"): its
// format, defined here once. The server writes it (ops/offsite-health.sh), the site answers it at
// /api/status/backup, and the watch on GitHub (.github/scripts/backup-watch.mjs) judges it. Plain
// JavaScript, so the watch runs it with Node alone, without the app's build.

/** @typedef {'ok' | 'failed' | 'not-set-up'} BackupState */

/**
 * The states the server writes
 * @type {readonly BackupState[]}
 */
export const BACKUP_STATES = Object.freeze(['ok', 'failed', 'not-set-up'])

/** The time of a check as the server writes it: `date -u +%Y-%m-%dT%H:%M:%SZ` */
const UTC_SECOND = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/

/**
 * @param {unknown} value
 * @returns {value is BackupState}
 */
export function isBackupState(value) {
  return typeof value === 'string' && BACKUP_STATES.includes(/** @type {BackupState} */ (value))
}

/**
 * A check time as the server writes it: UTC, to the second, and a real date (one that reads back
 * the same, so 30 February is refused).
 * @param {unknown} value
 * @returns {value is string}
 */
export function isCheckedTime(value) {
  if (typeof value !== 'string' || !UTC_SECOND.test(value)) return false
  const time = Date.parse(value)
  return !Number.isNaN(time) && new Date(time).toISOString() === value.replace('Z', '.000Z')
}
