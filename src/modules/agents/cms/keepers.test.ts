import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionConfig,
  PayloadRequest,
} from 'payload'
import { describe, expect, it, vi } from 'vitest'

import type { RunUpkeep } from '../domain/ports'
import type { UpkeepReach } from './flows'
import { refreshAfterReport, withRunKeepers } from './keepers'

/*
 * The run log's keeper hooks (#1698, #1931): a refresh that fails is logged and left for the hourly
 * pass, and never fails the save or delete of an event or post, or the report, that caused it,
 * whether the upkeep's flow rejects or reaching the flow throws. Each hook still answers the saved
 * item. The marks themselves: `application/runs/keepers.test.ts`, and on Payload
 * `cms/runRetention.payload.test.ts`.
 */

const POST = {
  id: 7,
  title: 'Road work',
  _status: 'published',
  agentRunId: 'run-a',
  sourceRunId: null,
}

/** A request whose logger the test reads. */
function request() {
  const logger = { info: vi.fn(), warn: vi.fn() }
  return { req: { payload: { logger } } as unknown as PayloadRequest, logger }
}

/** Reaches of each kind: one whose flow answers, one whose flow rejects, one that throws itself. */
function reaches<Name extends keyof RunUpkeep>(name: Name) {
  const flow = vi.fn(async () => 1)
  const working = (() => ({ [name]: flow })) as unknown as UpkeepReach<Name>
  const rejecting = (() => ({
    [name]: async () => Promise.reject(new Error('down')),
  })) as unknown as UpkeepReach<Name>
  const throwing = (() => {
    throw new Error('down')
  }) as UpkeepReach<Name>
  return {
    flow,
    working,
    failing: { 'the flow rejects': rejecting, 'reaching it throws': throwing },
  }
}

/** The two hooks `withRunKeepers` adds to a collection. */
function hooksOf(reach: UpkeepReach<'refreshAfterItem'>) {
  const { hooks } = withRunKeepers(reach)({ slug: 'posts', fields: [] } as CollectionConfig)
  return {
    afterChange: hooks?.afterChange?.at(-1) as CollectionAfterChangeHook,
    afterDelete: hooks?.afterDelete?.at(-1) as CollectionAfterDeleteHook,
  }
}

const afterChangeArgs = (req: PayloadRequest) =>
  ({
    collection: { slug: 'posts' },
    doc: POST,
    previousDoc: { ...POST, agentRunId: 'run-old' },
    req,
  }) as unknown as Parameters<CollectionAfterChangeHook>[0]

const afterDeleteArgs = (req: PayloadRequest) =>
  ({
    collection: { slug: 'posts' },
    doc: POST,
    id: POST.id,
    req,
  }) as unknown as Parameters<CollectionAfterDeleteHook>[0]

describe('withRunKeepers', () => {
  it('refreshes the marks of the runs behind a saved or deleted item, and answers the item', async () => {
    const { flow, working } = reaches('refreshAfterItem')
    const { afterChange, afterDelete } = hooksOf(working)
    const { req, logger } = request()
    const item = {
      kind: 'posts',
      id: '7',
      title: 'Road work',
      published: true,
      agentRunId: 'run-a',
      sourceRunId: null,
    }

    expect(await afterChange(afterChangeArgs(req))).toBe(POST)
    expect(flow).toHaveBeenLastCalledWith(item, {
      previous: { agentRunId: 'run-old', sourceRunId: null },
    })
    expect(await afterDelete(afterDeleteArgs(req))).toBe(POST)
    expect(flow).toHaveBeenLastCalledWith(item, { deleted: true })
    expect(logger.warn).not.toHaveBeenCalled()
  })

  for (const [how, reach] of Object.entries(reaches('refreshAfterItem').failing)) {
    it(`still answers the saved item, and logs the failure, when ${how}`, async () => {
      const { afterChange } = hooksOf(reach)
      const { req, logger } = request()
      expect(await afterChange(afterChangeArgs(req))).toBe(POST)
      expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
        { err: expect.any(Error) },
        'Keeper marks not refreshed after posts 7',
      )
    })

    it(`still answers the deleted item, and logs the failure, when ${how}`, async () => {
      const { afterDelete } = hooksOf(reach)
      const { req, logger } = request()
      expect(await afterDelete(afterDeleteArgs(req))).toBe(POST)
      expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
        { err: expect.any(Error) },
        'Keeper marks not refreshed after posts 7',
      )
    })
  }

  it('keeps the collection’s own hooks first', () => {
    const own = vi.fn()
    const { hooks } = withRunKeepers(reaches('refreshAfterItem').working)({
      slug: 'posts',
      fields: [],
      hooks: { afterChange: [own], afterDelete: [own] },
    } as CollectionConfig)
    expect(hooks?.afterChange).toHaveLength(2)
    expect(hooks?.afterChange?.[0]).toBe(own)
    expect(hooks?.afterDelete?.[0]).toBe(own)
  })
})

describe('refreshAfterReport', () => {
  const REPORT_DOC = { id: 12, run: 3 }
  const reportArgs = (req: PayloadRequest) =>
    ({ doc: REPORT_DOC, req }) as unknown as Parameters<CollectionAfterChangeHook>[0]

  it('refreshes the mark of the report’s run, and answers the report', async () => {
    const { flow, working } = reaches('refreshKeepers')
    const { req, logger } = request()
    expect(await refreshAfterReport(working)(reportArgs(req))).toBe(REPORT_DOC)
    expect(flow).toHaveBeenCalledExactlyOnceWith({ ids: ['3'] })
    expect(logger.warn).not.toHaveBeenCalled()
  })

  for (const [how, reach] of Object.entries(reaches('refreshKeepers').failing)) {
    it(`still answers the report, and logs the failure, when ${how}`, async () => {
      const { req, logger } = request()
      expect(await refreshAfterReport(reach)(reportArgs(req))).toBe(REPORT_DOC)
      expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
        { err: expect.any(Error) },
        'Keeper mark not refreshed after report 12',
      )
    })
  }
})
