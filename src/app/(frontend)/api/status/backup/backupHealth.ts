/**
 * Reads the off-site backup's public health summary for the route beside this file (#1577,
 * ops/offsite-backup.md, "The alert"). Its format is in src/platform/lib/offsiteBackupSummary.js.
 * Only the state and when it was checked ever leave the file.
 */
import { isBackupState, isCheckedTime, type BackupState } from '@/platform/lib/offsiteBackupSummary'

/** Where ops/offsite-health.sh writes the summary: OFFSITE_PUBLIC_STATUS in ops/environment.sh (a test ties them). */
export const BACKUP_HEALTH_FILE = '/var/lib/sprecher-east-status/offsite-backup.json'

export type BackupHealth = { state: BackupState; checked: string } | { state: 'unknown' }

const UNKNOWN: BackupHealth = { state: 'unknown' }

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
  if (!isBackupState(state) || !isCheckedTime(checked)) return UNKNOWN
  return { state, checked }
}
