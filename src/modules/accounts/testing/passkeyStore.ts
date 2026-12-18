import type { Payload } from 'payload'

import { createAccount } from '@/platform/payload/testing/inMemoryPayload'

export { newPasskey } from './passkeyFixtures'

// Shared setup of the passkey store's tests against real Payload on an in-memory SQLite database
// (#1313). A test file mocks `server-only` itself, then boots Payload with
// `bootPayload` (`src/platform/payload/testing`) in `beforeAll`.

let counter = 0

/** A guest account, made with access bypassed; gives its id. */
export async function makeAccount(payload: Payload): Promise<number> {
  const n = ++counter
  return (await createAccount(payload, 'guest', `person-${n}`)).id
}

/** Seconds-free clock for the tests: a fixed moment and offsets from it. */
export const NOW = new Date('2026-11-19T12:00:00.000Z')
export const minutesAfter = (n: number): Date => new Date(NOW.getTime() + n * 60_000)
