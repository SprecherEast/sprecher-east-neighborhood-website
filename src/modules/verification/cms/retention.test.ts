import type { PayloadRequest, TaskHandler } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import type { ConfirmationsDeleted } from '../domain/types'
import { fakeConfirmationFlows } from '../testing/fakeConfirmationFlows'
import { fakeRequest } from '../testing/fakeRequest'
import {
  CONFIRMATION_RETENTION_TASK,
  confirmationRetentionTask,
  deleteExpiredConfirmations,
} from './retention'

const HOUR = 60 * 60 * 1000
const NOW = Date.parse('2026-10-24T12:00:00.000Z')
const iso = (ms: number) => new Date(ms).toISOString()
/** 12 calendar months before NOW. */
const YEAR_AGO = Date.parse('2025-10-24T12:00:00.000Z')

/** A keeper that still needs these addresses. */
const keeping = (...emails: string[]) => vi.fn(async () => new Set(emails))

describe('deleteExpiredConfirmations (#274)', () => {
  it('deletes an unconfirmed address 48 hours after its last link, not before', async () => {
    const { docs, req } = fakeRequest()
    docs.push(
      {
        id: 1,
        email: 'stale@example.com',
        confirmedAt: null,
        lastSentAt: iso(NOW - 48 * HOUR - 1),
      },
      { id: 2, email: 'fresh@example.com', confirmedAt: null, lastSentAt: iso(NOW - 48 * HOUR) },
    )

    expect(await deleteExpiredConfirmations(req, [], NOW)).toEqual({ unconfirmed: 1, confirmed: 0 })
    expect(docs.map((doc) => doc.email)).toEqual(['fresh@example.com'])
  })

  it('deletes a confirmed address 12 months after it was confirmed when nothing still needs it', async () => {
    const { docs, req } = fakeRequest()
    docs.push(
      {
        id: 1,
        email: 'old@example.com',
        confirmedAt: iso(YEAR_AGO - 1),
        lastSentAt: iso(YEAR_AGO),
      },
      { id: 2, email: 'recent@example.com', confirmedAt: iso(YEAR_AGO), lastSentAt: iso(YEAR_AGO) },
    )

    expect(await deleteExpiredConfirmations(req, [keeping()], NOW)).toEqual({
      unconfirmed: 0,
      confirmed: 1,
    })
    expect(docs.map((doc) => doc.email)).toEqual(['recent@example.com'])
  })

  it('keeps a confirmed address any keeper still needs (a kept message, an account)', async () => {
    const { docs, req } = fakeRequest()
    const old = iso(YEAR_AGO - HOUR)
    docs.push(
      { id: 1, email: 'writes@example.com', confirmedAt: old, lastSentAt: old },
      { id: 2, email: 'resident@example.com', confirmedAt: old, lastSentAt: old },
      { id: 3, email: 'gone@example.com', confirmedAt: old, lastSentAt: old },
    )
    const messages = keeping('writes@example.com')
    const accounts = keeping('resident@example.com')

    await deleteExpiredConfirmations(req, [messages, accounts], NOW)

    expect(docs.map((doc) => doc.email)).toEqual(['writes@example.com', 'resident@example.com'])
    const asked = ['writes@example.com', 'resident@example.com', 'gone@example.com']
    expect(messages).toHaveBeenCalledWith(asked, req)
    expect(accounts).toHaveBeenCalledWith(asked, req)
  })

  it('keeps an unconfirmed address that got a new link between the check and the delete', async () => {
    const { docs, payload, req } = fakeRequest()
    docs.push({
      id: 1,
      email: 'ben@example.com',
      confirmedAt: null,
      lastSentAt: iso(NOW - 49 * HOUR),
    })
    const deleteRows = payload.db.deleteMany.getMockImplementation()
    payload.db.deleteMany.mockImplementationOnce(async (args) => {
      // Ben sends the form again while the task runs
      Object.assign(docs[0] ?? {}, { lastSentAt: iso(NOW) })
      await deleteRows?.(args)
    })

    expect(await deleteExpiredConfirmations(req, [], NOW)).toEqual({ unconfirmed: 0, confirmed: 0 })
    expect(docs).toHaveLength(1)
  })

  it('deletes nothing confirmed when a keeper fails, so the next run tries again', async () => {
    const { docs, req } = fakeRequest()
    docs.push({ id: 1, email: 'old@example.com', confirmedAt: iso(YEAR_AGO - 1), lastSentAt: null })
    const failing = vi.fn(async (): Promise<Set<string>> => {
      throw new Error('database busy')
    })

    await expect(deleteExpiredConfirmations(req, [failing], NOW)).rejects.toThrow('database busy')
    expect(docs).toHaveLength(1)
  })

  it('asks no keeper when no confirmed address is old enough', async () => {
    const { req } = fakeRequest()
    const keeper = keeping()
    await deleteExpiredConfirmations(req, [keeper], NOW)
    expect(keeper).not.toHaveBeenCalled()
  })
})

/** Runs the task's handler as Payload's jobs queue does, with this request. */
function run(task: ReturnType<typeof confirmationRetentionTask>, req: PayloadRequest) {
  const handler = task.handler as TaskHandler<{ input: object; output: ConfirmationsDeleted }>
  return handler({ req } as Parameters<typeof handler>[0])
}

describe('confirmationRetentionTask', () => {
  it('runs every hour in the retention queue', () => {
    const task = confirmationRetentionTask(fakeConfirmationFlows().flowsFor)
    expect(task.slug).toBe(CONFIRMATION_RETENTION_TASK)
    expect(task.schedule).toMatchObject([{ cron: '0 * * * *', queue: 'retention' }])
  })

  it('asks the flows of its own request, and logs counts only, never an address', async () => {
    const { flows, flowsFor } = fakeConfirmationFlows({
      deleteExpired: async () => ({ unconfirmed: 2, confirmed: 1 }),
    })
    const { payload, req } = fakeRequest()

    expect(await run(confirmationRetentionTask(flowsFor), req)).toEqual({
      output: { unconfirmed: 2, confirmed: 1 },
    })
    expect(flowsFor).toHaveBeenCalledExactlyOnceWith(req)
    expect(flows.deleteExpired).toHaveBeenCalledOnce()
    expect(payload.logger.info).toHaveBeenCalledExactlyOnceWith(
      'Retention: deleted 2 unconfirmed and 1 confirmed email confirmations',
    )
  })

  it('fails with the kind of failure only, never the address, so the next run tries again', async () => {
    const { flowsFor } = fakeConfirmationFlows({
      deleteExpired: async () => {
        throw new TypeError('DELETE … old@example.com')
      },
    })
    const { payload, req } = fakeRequest()
    const failure = run(confirmationRetentionTask(flowsFor), req)
    await expect(failure).rejects.toThrow(
      `Retention task ${CONFIRMATION_RETENTION_TASK} failed (TypeError)`,
    )
    await expect(failure).rejects.not.toThrow('old@example.com')
    expect(payload.logger.info).not.toHaveBeenCalled()
  })
})
