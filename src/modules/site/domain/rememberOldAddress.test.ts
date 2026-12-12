import { describe, expect, it } from 'vitest'

import type { AddressStore, ItemRef, StoredRedirect } from './addressStore'

import { rememberOldAddress } from './rememberOldAddress'

/** The redirects, kept in memory, with what the use case told the store to forget. */
function memoryStore(start: Array<[string, ItemRef | null]> = []) {
  let next = 1
  const rows = start.map(([from, target]) => ({ id: next++, from, target }))
  const forgotten: Array<[ItemRef, boolean]> = []
  const store: AddressStore = {
    startingAt: async (from): Promise<StoredRedirect[]> => rows.filter((row) => row.from === from),
    remove: async (id) =>
      void rows.splice(
        rows.findIndex((row) => row.id === id),
        1,
      ),
    sendTo: async (from, item) => {
      const known = rows.find((row) => row.from === from)
      if (known) known.target = item
      else rows.push({ id: next++, from, target: item })
    },
    forgetCached: (item, redirectsChanged) => void forgotten.push([item, redirectsChanged]),
  }
  const redirects = () => rows.map(({ from, target }) => [from, target?.id ?? null])
  return { store, redirects, forgotten }
}

const post: ItemRef = { kind: 'posts', id: 7 }
const rename = (earlier: string, now: string) => ({
  item: post,
  address: `/posts/${now}`,
  earlierAddress: `/posts/${earlier}`,
})

describe('rememberOldAddress', () => {
  it('sends the earlier address to the item itself', async () => {
    const { store, redirects } = memoryStore()

    await rememberOldAddress(rename('one', 'two'), store)

    expect(redirects()).toEqual([['/posts/one', 7]])
  })

  it('keeps every address the item had after three renames', async () => {
    const { store, redirects } = memoryStore()

    await rememberOldAddress(rename('one', 'two'), store)
    await rememberOldAddress(rename('two', 'three'), store)
    await rememberOldAddress(rename('three', 'four'), store)

    expect(redirects()).toEqual([
      ['/posts/one', 7],
      ['/posts/two', 7],
      ['/posts/three', 7],
    ])
  })

  it('removes the redirect of an address the item returns to, so it cannot loop', async () => {
    const { store, redirects, forgotten } = memoryStore()
    await rememberOldAddress(rename('one', 'two'), store)
    await rememberOldAddress(rename('two', 'three'), store)

    await rememberOldAddress(rename('three', 'one'), store)

    expect(redirects()).toEqual([
      ['/posts/two', 7],
      ['/posts/three', 7],
    ])
    expect(forgotten.at(-1)).toEqual([post, true])
  })

  it('leaves another item’s or a custom redirect from the address alone', async () => {
    const { store, redirects } = memoryStore([
      ['/posts/two', { kind: 'posts', id: 9 }],
      ['/posts/three', null],
    ])

    await rememberOldAddress(rename('one', 'two'), store)
    await rememberOldAddress(rename('one', 'three'), store)

    expect(redirects()).toEqual([
      ['/posts/two', 9],
      ['/posts/three', null],
      ['/posts/one', 7],
    ])
  })

  it('points an earlier address that redirected elsewhere at the item', async () => {
    const { store, redirects } = memoryStore([['/posts/one', null]])

    await rememberOldAddress(rename('one', 'two'), store)

    expect(redirects()).toEqual([['/posts/one', 7]])
  })

  it('tells the store to forget what it cached about the item, not the list when none was removed', async () => {
    const { store, forgotten } = memoryStore()

    await rememberOldAddress(rename('one', 'two'), store)

    expect(forgotten).toEqual([[post, false]])
  })
})
