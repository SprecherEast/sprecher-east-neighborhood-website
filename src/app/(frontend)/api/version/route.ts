import { readFileSync } from 'fs'
import { join } from 'path'
import { NextResponse } from 'next/server'

import { NO_STORE_HEADERS } from '@/platform/lib'

let cachedBuildId: string | null = null

function getBuildId(): string {
  if (cachedBuildId) return cachedBuildId

  try {
    cachedBuildId = readFileSync(join(process.cwd(), '.next', 'BUILD_ID'), 'utf-8').trim()
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      // Surface the failure so the GET handler can return 500
      throw error
    }
    // In dev mode, use a stable fallback — dev doesn't need version polling
    cachedBuildId = 'development'
  }

  return cachedBuildId
}

export async function GET() {
  try {
    return NextResponse.json({ buildId: getBuildId() }, { headers: NO_STORE_HEADERS })
  } catch {
    return NextResponse.json(
      { error: 'Build ID unavailable' },
      { status: 500, headers: NO_STORE_HEADERS },
    )
  }
}
