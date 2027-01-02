import { readFile } from 'fs/promises'
import { NextResponse } from 'next/server'

import { NO_STORE_HEADERS } from '@/platform/lib'
import { BACKUP_HEALTH_FILE, parseBackupHealth } from './backupHealth'

// read on every request: the server rewrites the file after each check
export const dynamic = 'force-dynamic'

/** The off-site backup's health for the watch on GitHub (#1577): `{ state, checked }`, or `{ state: 'unknown' }`. */
export async function GET() {
  const text = await readFile(BACKUP_HEALTH_FILE, 'utf8').catch(() => null)
  return NextResponse.json(parseBackupHealth(text), { headers: NO_STORE_HEADERS })
}
