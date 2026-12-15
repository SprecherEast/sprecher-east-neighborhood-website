import type { PayloadRequest } from 'payload'
import { vi } from 'vitest'

// For the cms/ tests: a Payload request that runs no operation, only a logger that records what is
// logged and the request's own context. The hooks reach storage through the flows `cms.ts` binds,
// so the tests give them the in-memory store (`inMemoryContact.ts`) instead.

/** A fake request: `req` is what the code receives, `payload` its logger. */
export function fakeRequest() {
  const payload = { logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }
  const req = { payload, context: {} } as unknown as PayloadRequest
  return { payload, req }
}
