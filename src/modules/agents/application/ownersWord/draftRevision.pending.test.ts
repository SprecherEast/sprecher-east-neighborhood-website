import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Caller } from '../../domain/caller'
import type { RevisionRequest } from '../../domain/ownersWordPorts'
import { revisionPending } from '../../domain/revision'
import { deskOf, liveItem, revisedItem, type StubDesk, TITLE } from '../../testing/ownersDesk'
import { draftRevision } from './draftRevision'

/*
 * A revision already pending on the item (#2208), on stubbed desks: a call never adds to it unless
 * it asks to, and every answer names all that differs from the live version, read after the save.
 */

const OWNER: Caller = { id: '2', scopes: ['read', 'suggest', 'publish'], credential: 'oauth' }

let posts: StubDesk
beforeEach(() => {
  posts = deskOf(revisedItem())
})

const revise = (extra: Partial<RevisionRequest> = {}) =>
  draftRevision(
    { desks: { posts, events: deskOf(null) }, bodies: { posts: vi.fn(), events: vi.fn() } },
    OWNER,
    { collection: 'posts', id: '7', title: TITLE, changes: { activeUntil: null }, ...extra },
    new Date('2026-12-29T09:00:00.000Z'),
    () => 'block-1',
  )

describe('a pending revision', () => {
  it.each([undefined, false])(
    'refuses a call with addToPending %s, naming its fields',
    async (addToPending) => {
      expect(await revise({ addToPending })).toEqual({
        refused: 'pending',
        differsFromLive: ['title'],
      })
      expect(posts.saveDraft).not.toHaveBeenCalled()
    },
  )

  it('is added to when the call asks for it, and the answer names both changes', async () => {
    const both = { ...revisedItem(), differsFromLive: ['title', 'activeUntil'] }
    posts.read.mockResolvedValueOnce(revisedItem()).mockResolvedValueOnce(both)
    expect(await revise({ addToPending: true })).toMatchObject({
      status: 'revision-drafted',
      changed: ['activeUntil'],
      differsFromLive: ['title', 'activeUntil'],
    })
    expect(posts.saveDraft).toHaveBeenCalledOnce()
  })

  it('is told only to a call that names the item by its live title', async () => {
    expect(await revise({ title: 'Another title' })).toEqual({ refused: 'not-revisable' })
  })

  it('has an answer that names its fields, or says they are not known', () => {
    expect(revisionPending(['title', 'content'])).toContain('live version in: title, content.')
    expect(revisionPending(null)).toContain('What it changes is not known.')
    expect(revisionPending([])).toContain('So far it changes nothing.')
  })
})

describe('a save landing between the read and ours', () => {
  it('asks the desk to save only over the version it read, and says so when another came', async () => {
    posts = deskOf(liveItem())
    posts.saveDraft.mockResolvedValueOnce({ status: 'stale' })
    expect(await revise()).toEqual({ refused: 'stale' })
    expect(posts.saveDraft.mock.calls[0]?.[2]).toMatchObject({ version: 'v2', versionOnly: true })
  })

  it('refuses before saving when the version read is not known', async () => {
    const item = liveItem()
    posts = deskOf({ ...item, state: { ...item.state, latestVersion: null } })
    expect(await revise()).toEqual({ refused: 'stale' })
    expect(posts.saveDraft).not.toHaveBeenCalled()
  })
})

describe('the answer after the save', () => {
  it('says the difference is not known when the item can’t be read back, since it is saved', async () => {
    posts = deskOf(liveItem())
    posts.read.mockResolvedValueOnce(liveItem()).mockRejectedValueOnce(new Error('Database busy'))
    expect(await revise()).toMatchObject({ status: 'revision-drafted', differsFromLive: null })
  })
})
