import type { Payload } from 'payload'

import { createAccount } from '@/platform/payload/testing/inMemoryPayload'

import { NOW } from './passkeyFixtures'

export { newPasskey, NOW } from './passkeyFixtures'

// Shared setup of the passkey store's tests against real Payload on an in-memory SQLite database
// (#1313). A test file mocks `server-only` itself, then boots Payload with
// `bootPayload` (`src/platform/payload/testing`) in `beforeAll`.

let counter = 0

/** A guest account, made with access bypassed; gives its id. */
export async function makeAccount(payload: Payload): Promise<number> {
  const n = ++counter
  return (await createAccount(payload, 'guest', `person-${n}`)).id
}

/** Offsets from the tests' fixed moment, `NOW`. */
export const minutesAfter = (n: number): Date => new Date(NOW.getTime() + n * 60_000)
