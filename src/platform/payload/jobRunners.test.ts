import { describe, expect, it } from 'vitest'

import { JOB_RUNNERS } from './jobRunners'

/**
 * Pins the job runners the app starts in its one PM2 process (#141, #274, #1976). A change here changes
 * when scheduled posts go live or when personal data is deleted, so it has to be deliberate.
 */
describe('JOB_RUNNERS', () => {
  it('runs the retention queue every 10 minutes, scheduled publishing every minute and the publisher every 5', () => {
    expect(JOB_RUNNERS).toEqual([
      { cron: '*/10 * * * *', queue: 'retention' },
      { cron: '* * * * *', queue: 'default', limit: 10, disableScheduling: true },
      { cron: '*/5 * * * *', queue: 'agent-publisher', limit: 1 },
    ])
  })

  it('never runs every queue at once', () => {
    for (const runner of JOB_RUNNERS) expect(runner.allQueues).toBeUndefined()
  })
})
