import type { PayloadRequest, TaskHandler } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { fakeRequest } from '../testing/fakeRequest'
import {
  inMemoryContact,
  inMemorySubmissions,
  type StoredSubmission,
} from '../testing/inMemoryContact'
import { CONTACT_RETENTION_TASK, contactRetentionTask, keepSendersWithMessages } from './retention'

const NOW = Date.parse('2026-10-24T12:00:00.000Z')

const message = (id: string, more: Partial<StoredSubmission> = {}): StoredSubmission => ({
  id,
  createdAt: new Date(0).toISOString(),
  senderEmail: 'ana@example.com',
  emailConfirmed: true,
  heldEmails: null,
  ...more,
})

/** The flows as `cms.ts` binds them, on the in-memory store holding these messages. */
function contactWith(messages: StoredSubmission[]) {
  const submissions = inMemorySubmissions({}, messages)
  const flows = inMemoryContact({}, { submissions })
  return { submissions, flows, flowsFor: () => flows }
}

describe('keepSendersWithMessages', () => {
  it('keeps the addresses that still have a stored message', async () => {
    const { flowsFor } = contactWith([message('1'), message('2', { senderEmail: null })])
    const kept = await keepSendersWithMessages(flowsFor)(
      ['ana@example.com', 'gone@example.com'],
      fakeRequest().req,
    )
    expect([...kept]).toEqual(['ana@example.com'])
  })

  it('asks the flows of the confirmation task’s own request', async () => {
    const { flows } = contactWith([])
    const flowsFor = vi.fn((_req: PayloadRequest) => flows)
    const { req } = fakeRequest()
    await keepSendersWithMessages(flowsFor)([], req)
    expect(flowsFor).toHaveBeenCalledExactlyOnceWith(req)
  })
})

describe('contactRetentionTask', () => {
  const run = (task: ReturnType<typeof contactRetentionTask>, req: PayloadRequest) => {
    const handler = task.handler as TaskHandler<{ input: object; output: object }>
    return handler({ req } as Parameters<typeof handler>[0])
  }

  it('runs every hour in the retention queue and logs a count only', async () => {
    const { submissions, flowsFor } = contactWith([message('1', { emailConfirmed: false })])
    const task = contactRetentionTask(flowsFor)
    expect(task.slug).toBe(CONTACT_RETENTION_TASK)
    expect(task.schedule).toMatchObject([{ cron: '0 * * * *', queue: 'retention' }])

    const { payload, req } = fakeRequest()
    expect(await run(task, req)).toEqual({ output: { deleted: 1 } })
    expect(submissions.messages).toEqual([])
    expect(payload.logger.info).toHaveBeenCalledWith('Retention: deleted 1 contact messages')
  })

  it('deletes what is due at the time it runs', async () => {
    vi.useFakeTimers({ now: NOW })
    try {
      const { flows } = contactWith([])
      const deleteExpiredSubmissions = vi.spyOn(flows, 'deleteExpiredSubmissions')
      await run(
        contactRetentionTask(() => flows),
        fakeRequest().req,
      )
      expect(deleteExpiredSubmissions).toHaveBeenCalledExactlyOnceWith(NOW)
    } finally {
      vi.useRealTimers()
    }
  })

  it('fails with a message that holds no address when a query fails', async () => {
    const { submissions, flowsFor } = contactWith([message('1', { emailConfirmed: false })])
    const cause = Object.assign(new Error('database is locked'), { code: 'SQLITE_BUSY' })
    vi.spyOn(submissions, 'oldEnoughToDelete').mockRejectedValueOnce(
      Object.assign(new Error('Failed query: params: ana@example.com'), {
        name: 'DrizzleQueryError',
        cause,
      }),
    )
    const error = await Promise.resolve(
      run(contactRetentionTask(flowsFor), fakeRequest().req),
    ).catch((e: unknown) => e as Error)
    expect((error as Error).message).toBe(
      'Retention task deleteExpiredContactMessages failed (DrizzleQueryError SQLITE_BUSY)',
    )
    expect((error as Error).stack).not.toContain('@example.com')
  })
})
