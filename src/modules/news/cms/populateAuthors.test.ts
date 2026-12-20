import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import type { Post } from '@/payload-types'

import type { AuthorNames } from '../domain/ports'
import { inMemoryAuthorNames } from '../testing/inMemoryAuthorNames'
import { createPopulateAuthors } from './populateAuthors'

const ACCOUNTS = [
  { id: '1', name: 'Ana' },
  { id: '2', name: 'Ben' },
]

const logger = { error: vi.fn() }
const req = { payload: { logger } } as unknown as PayloadRequest

/** Runs the hook as Payload does after reading a post, with `names` as the accounts' names. */
function read(doc: Partial<Post>, names: AuthorNames = inMemoryAuthorNames(ACCOUNTS)) {
  const namesFor = vi.fn((_req: PayloadRequest) => names)
  const hook = createPopulateAuthors(namesFor)
  const run = hook({ doc: doc as Post, req } as Parameters<typeof hook>[0])
  return { namesFor, done: Promise.resolve(run) }
}

describe('populateAuthors (#1880)', () => {
  it('names the authors in the order the editors set, read through the request’s names', async () => {
    const { namesFor, done } = read({ authors: [2, 1] })

    expect((await done).populatedAuthors).toEqual([
      { id: '2', name: 'Ben' },
      { id: '1', name: 'Ana' },
    ])
    expect(namesFor).toHaveBeenCalledWith(req)
  })

  it('asks once for every author, a loaded one by its id', async () => {
    const names = inMemoryAuthorNames(ACCOUNTS)

    await read({ authors: [{ id: 1 } as never, 2] }, names).done

    expect(names.asked).toEqual([['1', '2']])
  })

  it('leaves out an author whose account is gone', async () => {
    const { done } = read({ authors: [1, 9, 2] })

    expect((await done).populatedAuthors).toEqual(ACCOUNTS)
  })

  it('leaves a post with no authors untouched and asks nothing', async () => {
    const names = inMemoryAuthorNames(ACCOUNTS)
    const stored = [{ id: 'x', name: 'Kept' }]

    expect(
      (await read({ authors: [], populatedAuthors: stored }, names).done).populatedAuthors,
    ).toBe(stored)
    expect((await read({ populatedAuthors: stored }, names).done).populatedAuthors).toBe(stored)
    expect(names.asked).toEqual([])
  })

  it('leaves the post untouched when no author’s account is found', async () => {
    const stored = [{ id: 'x', name: 'Kept' }]

    expect((await read({ authors: [9], populatedAuthors: stored }).done).populatedAuthors).toBe(
      stored,
    )
  })

  it('writes only each author’s id and name, whatever else the names read gave', async () => {
    const leaky: AuthorNames = {
      namesOf: async () => [{ id: '1', name: 'Ana', email: 'ana@example.com' } as never],
    }

    const { populatedAuthors } = await read({ authors: [1] }, leaky).done

    expect(populatedAuthors).toEqual([{ id: '1', name: 'Ana' }])
    expect(Object.keys(populatedAuthors?.[0] ?? {})).toEqual(['id', 'name'])
  })

  it('logs a failed read and still gives the post, without names, as before', async () => {
    logger.error.mockClear()
    const failing: AuthorNames = { namesOf: () => Promise.reject(new Error('database down')) }

    const doc = await read({ id: 3, authors: [1] }, failing).done

    expect(doc).toMatchObject({ id: 3, authors: [1] })
    expect(doc.populatedAuthors).toBeUndefined()
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ msg: 'Could not read the authors of post 3' }),
    )
  })
})
