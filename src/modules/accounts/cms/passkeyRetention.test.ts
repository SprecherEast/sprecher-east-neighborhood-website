import { afterEach, describe, expect, it, vi } from 'vitest'

import { RETENTION_SCHEDULE } from '@/platform/payload/retentionJobs'

import { recordingHookFlows } from '../testing/recordingHookFlows'
import { runRetentionTask } from '../testing/runRetentionTask'
import { PASSKEY_CHALLENGE_RETENTION_TASK, passkeyChallengeRetentionTask } from './passkeyRetention'

// Which challenges go is the store's, held by the contract (`testing/contract/housekeeping.ts`);
// here, that the task asks its own request's flows at the time it runs and logs a count only.

const NOW = new Date('2026-11-19T12:00:00.000Z')

afterEach(() => {
  vi.useRealTimers()
})

describe('passkeyChallengeRetentionTask (#1313)', () => {
  it('runs on the retention schedule under its own slug and label', () => {
    const task = passkeyChallengeRetentionTask(() => recordingHookFlows())
    expect(task.slug).toBe(PASSKEY_CHALLENGE_RETENTION_TASK)
    expect(task.slug).toBe('deleteExpiredPasskeyChallenges')
    expect(task.label).toBe('Delete expired passkey challenges')
    expect(task.schedule).toBe(RETENTION_SCHEDULE)
  })

  it('sweeps at the time it runs, through its own request’s flows, and logs a count only', async () => {
    vi.useFakeTimers({ now: NOW })
    const flows = recordingHookFlows()
    const sweep = vi.spyOn(flows, 'deleteExpiredChallenges').mockResolvedValue(2)

    const { result, info, req, flowsFor } = await runRetentionTask(
      passkeyChallengeRetentionTask,
      flows,
    )

    expect(await result).toEqual({ output: { deleted: 2 } })
    expect(sweep).toHaveBeenCalledExactlyOnceWith(NOW)
    expect(flowsFor).toHaveBeenCalledExactlyOnceWith(req)
    expect(info).toHaveBeenCalledWith('Retention: deleted 2 expired passkey challenges')
  })

  it('fails with the task’s name and the error’s code, never a query’s parameters', async () => {
    const flows = recordingHookFlows()
    vi.spyOn(flows, 'deleteExpiredChallenges').mockRejectedValue(
      Object.assign(new Error('secret-challenge-value'), { code: 'SQLITE_BUSY' }),
    )
    const { result } = await runRetentionTask(passkeyChallengeRetentionTask, flows)
    await expect(result).rejects.toThrow(
      `Retention task ${PASSKEY_CHALLENGE_RETENTION_TASK} failed (Error SQLITE_BUSY)`,
    )
  })
})
