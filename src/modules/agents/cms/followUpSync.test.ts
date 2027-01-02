import type { CollectionConfig, PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { FollowUpUpkeep } from '../domain/followUpPorts'
import type { FollowUpItem } from '../domain/followUps'
import { createFollowUpSyncTask, FOLLOW_UP_SYNC_TASK, withFollowUps } from './followUpSync'

/*
 * What keeps the follow-ups list true by itself, at the edge (#2284): the hourly job logs counts
 * only and fails naming no data, and a delete lets go of what was found before it, and never fails
 * because of the list. Both against real Payload: `src/payload.config.followUps.test.ts`.
 */

const requestOf = () => {
  const logger = { info: vi.fn(), warn: vi.fn() }
  return { logger, req: { payload: { logger }, context: {} } as unknown as PayloadRequest }
}

describe('the hourly job', () => {
  const run = (syncTimelines: FollowUpUpkeep['syncTimelines']) => {
    const { logger, req } = requestOf()
    const task = createFollowUpSyncTask(() => ({ syncTimelines }))
    const handler = task.handler as unknown as (args: { req: PayloadRequest }) => Promise<unknown>
    return { logger, answer: handler({ req }) }
  }

  it('matches the list to the timelines and logs how many changed', async () => {
    const { logger, answer } = run(async () => ({ added: 2, corrected: 3, removed: 1 }))
    expect(await answer).toEqual({ output: { added: 2, corrected: 3, removed: 1 } })
    expect(logger.info).toHaveBeenCalledWith('Follow-ups: 2 added, 3 corrected, 1 removed')
  })

  it('fails, naming nothing it read, when the timelines can’t be read', async () => {
    const { logger, answer } = run(async () => {
      throw new Error('Road work by Ana')
    })
    await expect(answer).rejects.toThrow(`Retention task ${FOLLOW_UP_SYNC_TASK} failed (Error)`)
    expect(logger.info).not.toHaveBeenCalled()
  })
})

describe('deleting an item', () => {
  const upkeep = {
    followUpsOf: vi.fn(async (_item: FollowUpItem) => ['4', '5']),
    forget: vi.fn(async () => {}),
  }
  beforeEach(() => vi.clearAllMocks())

  /**
   * Runs the hooks a collection gets, as Payload does around a delete: each is handed the context
   * of its moment, and every read Payload makes for the same request puts a new one on it.
   */
  async function deleteFrom(slug: string, flows = upkeep) {
    const { logger, req } = requestOf()
    const reading = {
      forget: flows.forget,
      followUpsOf: async (item: FollowUpItem) => {
        req.context = { ...req.context }
        return flows.followUpsOf(item)
      },
    }
    const { hooks } = withFollowUps(() => reading)({ slug, fields: [] } as CollectionConfig)
    const args = () =>
      ({ collection: { slug }, context: req.context, doc: { id: 7 }, id: 7, req }) as never
    for (const hook of hooks?.beforeDelete ?? []) await hook(args())
    for (const hook of hooks?.afterDelete ?? []) await hook(args())
    return logger
  }

  it('lets go of its follow-ups, found before it was deleted', async () => {
    await deleteFrom('posts')
    expect(upkeep.followUpsOf).toHaveBeenCalledExactlyOnceWith({ collection: 'posts', id: '7' })
    expect(upkeep.forget).toHaveBeenCalledExactlyOnceWith(['4', '5'])
  })

  it.each(['followUpsOf', 'forget'] as const)('still succeeds when %s fails', async (name) => {
    const broken = vi.fn(async () => {
      throw new Error('locked')
    })
    const logger = await deleteFrom('events', { ...upkeep, [name]: broken })
    expect(logger.warn).toHaveBeenCalledOnce()
  })

  it('keeps the hooks the collection had', () => {
    const own = vi.fn()
    const posts = { slug: 'posts', fields: [], hooks: { beforeDelete: [own], afterDelete: [own] } }
    const { hooks } = withFollowUps(() => upkeep)(posts as unknown as CollectionConfig)
    expect(hooks?.beforeDelete?.[0]).toBe(own)
    expect(hooks?.afterDelete?.[0]).toBe(own)
    expect(hooks?.beforeDelete).toHaveLength(2)
  })
})
