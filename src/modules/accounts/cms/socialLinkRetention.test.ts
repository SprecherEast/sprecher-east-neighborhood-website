import { afterEach, describe, expect, it, vi } from 'vitest'

import { RETENTION_SCHEDULE } from '@/platform/payload/retentionJobs'

import { recordingHookFlows } from '../testing/recordingHookFlows'
import { runRetentionTask } from '../testing/runRetentionTask'
import { SOCIAL_LINK_RETENTION_TASK, socialLinkRetentionTask } from './socialLinkRetention'

// Which parked answers go is the store's, held by the contract (`testing/contract/housekeeping.ts`);
// here, that the task asks its own request's flows at the time it runs and logs a count only.

const NOW = new Date('2026-11-20T12:00:00.000Z')

afterEach(() => {
  vi.useRealTimers()
})

describe('socialLinkRetentionTask (#1338)', () => {
  it('runs on the retention schedule under its own slug and label', () => {
    const task = socialLinkRetentionTask(() => recordingHookFlows())
    expect(task.slug).toBe(SOCIAL_LINK_RETENTION_TASK)
    expect(task.slug).toBe('deleteExpiredSocialLinkRequests')
    expect(task.label).toBe('Delete expired pending Google links')
    expect(task.schedule).toBe(RETENTION_SCHEDULE)
  })

  it('logs a count only, never a Google id or an email', async () => {
    vi.useFakeTimers({ now: NOW })
    const flows = recordingHookFlows()
    const sweep = vi.spyOn(flows, 'deleteExpiredLinkRequests').mockResolvedValue(2)

    const { result, info, req, flowsFor } = await runRetentionTask(socialLinkRetentionTask, flows)

    expect(await result).toEqual({ output: { deleted: 2 } })
    expect(sweep).toHaveBeenCalledExactlyOnceWith(NOW)
    expect(flowsFor).toHaveBeenCalledExactlyOnceWith(req)
    expect(info).toHaveBeenCalledWith('Retention: deleted 2 expired pending Google links')
  })
})
