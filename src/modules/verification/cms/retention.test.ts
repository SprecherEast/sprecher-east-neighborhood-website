import type { PayloadRequest, TaskHandler } from 'payload'
import { describe, expect, it } from 'vitest'

import type { ConfirmationsDeleted } from '../domain/types'
import { fakeConfirmationFlows } from '../testing/fakeConfirmationFlows'
import { fakeRequest } from '../testing/fakeRequest'
import { CONFIRMATION_RETENTION_TASK, confirmationRetentionTask } from './retention'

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
