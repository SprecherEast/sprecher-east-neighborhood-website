import { describe, expect, it, vi } from 'vitest'

import { upkeepWorld } from '../../testing/runUpkeepHarness'
import { refreshAfterItem, refreshEveryKeeper, refreshKeepers } from './keepers'

/*
 * The run log's keeper mark (#1698, #1931): a run is marked once an item behind it is published (a
 * suggestion it made, an item reviewed from it, or an item one of its reports pointed at), the items
 * listed, and the mark is never cleared. On the in-memory run log and the kernel's in-memory
 * suggestions; against real Payload, through the hooks `payload.config.ts` adds:
 * `cms/sourceRun.payload.test.ts`, `cms/runReports.payload.test.ts`.
 */

const runs = () => [
  { id: '1', runId: 'run-a', agent: '10' },
  { id: '2', runId: 'run-b', agent: '10' },
  { id: '3', runId: 'run-c', agent: '10' },
]

describe('refreshKeepers', () => {
  it('marks a run behind a published item, events before posts, and changes nothing twice', async () => {
    const w = upkeepWorld(runs())
    await w.file('posts', 'Road work', { agentRunId: 'run-a', publish: true })
    await w.file('events', 'Skating', { agentRunId: 'other', sourceRunId: 'run-a', publish: true })

    expect(await refreshKeepers(w.runLog, w.published, { runIds: ['run-a'] })).toBe(1)
    expect(w.runOf('1')?.mark).toEqual({
      isKeeper: true,
      keptFor: 'events 1: Skating\nposts 1: Road work',
    })
    expect(await refreshKeepers(w.runLog, w.published, { ids: ['1'] })).toBe(0)
  })

  it('leaves a run unmarked while what it led to is only a draft', async () => {
    const w = upkeepWorld(runs())
    await w.file('posts', 'Held', { agentRunId: 'run-b', publish: false })
    expect(await refreshKeepers(w.runLog, w.published, { runIds: ['run-b'] })).toBe(0)
    expect(w.runOf('2')?.mark).toBeUndefined()
  })

  it('marks a run whose report points at a published item', async () => {
    const w = upkeepWorld(runs())
    const live = await w.file('events', 'Tree lighting', { agentRunId: 'staff', publish: true })
    w.report('3', 'events', live)
    expect(await refreshKeepers(w.runLog, w.published, { ids: ['3'] })).toBe(1)
    expect(w.runOf('3')?.mark).toEqual({ isKeeper: true, keptFor: 'events 1: Tree lighting' })
  })

  it('never clears a mark, though the item is taken back', async () => {
    const w = upkeepWorld(runs())
    const id = await w.file('posts', 'Road work', { agentRunId: 'run-a', publish: true })
    await refreshKeepers(w.runLog, w.published, { runIds: ['run-a'] })
    await w.posts.desk.takeBack(id, { decision: 'Taken back.' })

    expect(await refreshKeepers(w.runLog, w.published, { runIds: ['run-a'] })).toBe(0)
    expect(w.runOf('1')?.mark).toEqual({ isKeeper: true, keptFor: 'posts 1: Road work' })
  })

  it('reads and writes nothing when no run is named', async () => {
    const w = upkeepWorld(runs())
    const marksOf = vi.spyOn(w.runLog, 'marksOf')
    expect(await refreshKeepers(w.runLog, w.published, {})).toBe(0)
    expect(marksOf).not.toHaveBeenCalled()
  })
})

describe('refreshEveryKeeper', () => {
  it('checks every run, and says how many marks it put right', async () => {
    const w = upkeepWorld(runs())
    await w.file('posts', 'Road work', { agentRunId: 'run-a', publish: true })
    await w.file('posts', 'Leaf pickup', { agentRunId: 'run-c', publish: true })
    expect(await refreshEveryKeeper(w.runLog, w.published)).toBe(2)
    expect(w.runOf('2')?.mark).toBeUndefined()
    expect(await refreshEveryKeeper(w.runLog, w.published)).toBe(0)
  })
})

describe('refreshAfterItem', () => {
  it('marks the runs the item names now and named before', async () => {
    const w = upkeepWorld(runs())
    const id = await w.file('posts', 'Road work', {
      agentRunId: 'run-a',
      sourceRunId: 'run-b',
      publish: true,
    })
    const item = {
      kind: 'posts',
      id,
      title: 'Road work',
      published: true,
      agentRunId: 'run-a',
      sourceRunId: 'run-b',
    }
    expect(
      await refreshAfterItem(w.runLog, w.published, item, { previous: { sourceRunId: 'run-c' } }),
    ).toBe(2)
    expect(w.runOf('1')?.mark?.isKeeper).toBe(true)
    expect(w.runOf('2')?.mark?.isKeeper).toBe(true)
    // Named before, but nothing behind it is published
    expect(w.runOf('3')?.mark).toBeUndefined()
  })

  it('marks a run whose report points at the item', async () => {
    const w = upkeepWorld(runs())
    const id = await w.file('events', 'Skating', { agentRunId: 'staff', publish: true })
    w.report('2', 'events', id)
    const item = { kind: 'events', id, title: 'Skating', published: true, agentRunId: 'staff' }
    expect(await refreshAfterItem(w.runLog, w.published, item)).toBe(1)
    expect(w.runOf('2')?.mark).toEqual({ isKeeper: true, keptFor: 'events 1: Skating' })
  })

  it('counts a published item deleted just now as published, and a deleted draft as not', async () => {
    const w = upkeepWorld(runs())
    const gone = { kind: 'posts', id: '40', title: 'Gone', published: true, agentRunId: 'run-a' }
    expect(await refreshAfterItem(w.runLog, w.published, gone, { deleted: true })).toBe(1)
    expect(w.runOf('1')?.mark).toEqual({ isKeeper: true, keptFor: 'posts 40: Gone' })

    const draft = { ...gone, id: '41', published: false, agentRunId: 'run-b' }
    expect(await refreshAfterItem(w.runLog, w.published, draft, { deleted: true })).toBe(0)
    expect(w.runOf('2')?.mark).toBeUndefined()
  })

  it('reads no run when the item names none and no report points at it', async () => {
    const w = upkeepWorld(runs())
    const runsNamed = vi.spyOn(w.runLog, 'runsNamed')
    const item = { kind: 'posts', id: '5', title: 'Staff post', published: true }
    expect(await refreshAfterItem(w.runLog, w.published, item, { previous: null })).toBe(0)
    expect(runsNamed).not.toHaveBeenCalled()
  })
})
