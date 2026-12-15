import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { retentionStoreFor } from './retention'

// What only the Payload adapter promises for retention, beyond the contract (`forms.test.ts`): the
// task runs as nobody, so its reads bypass access, read only what the rules need, and the delete
// is one statement that checks again.

const NOW = Date.parse('2026-10-24T12:00:00.000Z')

const requestWith = (payload: Record<string, unknown>) => ({ payload }) as unknown as PayloadRequest

describe('the Payload storage of contact messages, for retention', () => {
  it('reads with access bypassed, and only the fields the rules need', async () => {
    const find = vi.fn(async () => ({ docs: [] }))
    const req = requestWith({ find })
    await retentionStoreFor(req).oldEnoughToDelete(NOW)
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'form-submissions',
        overrideAccess: true,
        select: {
          createdAt: true,
          form: true,
          senderEmail: true,
          emailConfirmed: true,
          retentionHold: true,
        },
        req,
      }),
    )
  })

  it('deletes in one statement that checks hold and age again, then counts what is left', async () => {
    const deleteMany = vi.fn(async () => {})
    const count = vi.fn(async () => ({ totalDocs: 1 }))
    const req = requestWith({ db: { deleteMany }, count })
    expect(await retentionStoreFor(req).deleteStillExpired(['3', '4'], NOW)).toBe(1)
    expect(deleteMany).toHaveBeenCalledExactlyOnceWith({
      collection: 'form-submissions',
      where: {
        and: [
          { id: { in: [3, 4] } },
          expect.objectContaining({
            and: expect.arrayContaining([{ retentionHold: { not_equals: true } }]),
          }),
        ],
      },
      req,
    })
    expect(count).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: [3, 4] } }, overrideAccess: true }),
    )
  })

  it('asks nothing for no addresses', async () => {
    const find = vi.fn()
    expect((await retentionStoreFor(requestWith({ find })).sendersWithMessages([])).size).toBe(0)
    expect(find).not.toHaveBeenCalled()
  })
})
