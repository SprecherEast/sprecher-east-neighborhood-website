import { beforeEach, describe, expect, it, vi } from 'vitest'

// React's `cache` only remembers inside a server request, so the tests stand in a memo with its
// rule: within one request, the same arguments (compared by identity, as React does) give the first
// answer back; a new request remembers nothing. `newRequest()` ends one request and starts the next.
const requests = vi.hoisted(() => ({ current: new Map<unknown, Map<unknown, unknown>>() }))
const newRequest = () => {
  requests.current = new Map()
}

vi.mock('react', () => ({
  cache: <A extends unknown[], R>(fn: (...args: A) => R) => {
    return (...args: A) => {
      const seen = requests.current.get(fn) ?? new Map<unknown, unknown>()
      requests.current.set(fn, seen)
      const key = args[0]
      if (!seen.has(key)) seen.set(key, fn(...args))
      return seen.get(key) as R
    }
  },
}))

import { oncePerRequest, oncePerRequestByValue } from './requestMemo'

beforeEach(newRequest)

describe('oncePerRequest', () => {
  it('runs a function of no argument once, however often it is asked', async () => {
    const read = vi.fn(async () => 'menu')
    const memo = oncePerRequest(read)

    expect(await memo()).toBe('menu')
    expect(await memo()).toBe('menu')
    expect(read).toHaveBeenCalledOnce()
  })

  it('runs once for the same value and again for a different one', async () => {
    const read = vi.fn(async (slug: string) => `page ${slug}`)
    const memo = oncePerRequest(read)

    await memo('a')
    await memo('a')
    expect(read).toHaveBeenCalledTimes(1)

    expect(await memo('b')).toBe('page b')
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('remembers nothing from one request in the next', async () => {
    const read = vi.fn(async (slug: string) => `page ${slug}`)
    const memo = oncePerRequest(read)

    await memo('a')
    newRequest()
    await memo('a')

    expect(read).toHaveBeenCalledTimes(2)
  })

  it('does not swallow a failed read', async () => {
    const memo = oncePerRequest(async (slug: string) => Promise.reject(new Error(`no ${slug}`)))

    await expect(memo('a')).rejects.toThrow('no a')
  })
})

describe('oncePerRequestByValue', () => {
  it('runs once for two equal objects built the same way', async () => {
    const read = vi.fn(async (query: { from: string; limit: number }) => [query.limit])
    const memo = oncePerRequestByValue(read)

    await memo({ from: '2026-12-12', limit: 3 })
    await memo({ from: '2026-12-12', limit: 3 })

    expect(read).toHaveBeenCalledOnce()
  })

  it('runs once for two equal objects whatever the order of their fields, nested ones too', async () => {
    type Query = { window: { from: string; until: string }; limit: number }
    const read = vi.fn(async (query: Query) => [query.limit])
    const memo = oncePerRequestByValue(read)

    await memo({ window: { from: '2026-12-12', until: '2026-12-19' }, limit: 3 })
    await memo({ limit: 3, window: { until: '2026-12-19', from: '2026-12-12' } })

    expect(read).toHaveBeenCalledOnce()
  })

  it('treats a field left undefined as the same question as one left out', async () => {
    const read = vi.fn(async (query: { limit: number; excludeId?: string }) => [query.limit])
    const memo = oncePerRequestByValue(read)

    await memo({ limit: 3 })
    await memo({ limit: 3, excludeId: undefined })

    expect(read).toHaveBeenCalledOnce()
  })

  it('runs again for an object that differs in any value', async () => {
    const read = vi.fn(async (query: { from: string; limit: number }) => [query.limit])
    const memo = oncePerRequestByValue(read)

    await memo({ from: '2026-12-12', limit: 3 })
    await memo({ from: '2026-12-12', limit: 4 })

    expect(read).toHaveBeenCalledTimes(2)
  })

  it('never gives one question the answer to another', async () => {
    const read = vi.fn(async (query: Record<string, unknown>) => JSON.stringify(query))
    const memo = oncePerRequestByValue(read)
    // Pairs a careless key could confuse: a number and its text, null and a missing field, a list
    // in another order, and a field name holding the characters that separate fields.
    const questions = [
      { id: 1 },
      { id: '1' },
      { id: null },
      {},
      { tags: ['a', 'b'] },
      { tags: ['b', 'a'] },
      { 'a,"b":1': 1 },
      { a: 1, b: 1 },
      { nested: { a: 1 } },
      { nested: '{"a":1}' },
    ]

    const answers = await Promise.all(questions.map((query) => memo(query)))

    expect(read).toHaveBeenCalledTimes(questions.length)
    expect(answers).toEqual(questions.map((query) => JSON.stringify(query)))
  })

  it('remembers nothing from one request in the next', async () => {
    const read = vi.fn(async (query: { id: string }) => query.id)
    const memo = oncePerRequestByValue(read)

    await memo({ id: 'x' })
    newRequest()
    await memo({ id: 'x' })

    expect(read).toHaveBeenCalledTimes(2)
  })

  it('hands the function the object itself, not its text', async () => {
    const read = vi.fn(async (query: { source: string }) => query.source)
    const memo = oncePerRequestByValue(read)

    expect(await memo({ source: 'all' })).toBe('all')
    expect(read).toHaveBeenCalledWith({ source: 'all' })
  })

  it('does not swallow a failed read', async () => {
    const memo = oncePerRequestByValue(async (query: { id: string }) =>
      Promise.reject(new Error(`no ${query.id}`)),
    )

    await expect(memo({ id: 'x' })).rejects.toThrow('no x')
  })

  it('accepts only JSON values in the type of its query', () => {
    const read = async (query: object) => query

    // @ts-expect-error A date would come back from JSON as text
    oncePerRequestByValue<{ on: Date }, Promise<object>>(read)
    // @ts-expect-error A map would come back from JSON as an empty object
    oncePerRequestByValue<{ seen: Map<string, number> }, Promise<object>>(read)
    // @ts-expect-error JSON has no bigint
    oncePerRequestByValue<{ total: bigint }, Promise<object>>(read)
    // @ts-expect-error A function would vanish from the JSON
    oncePerRequestByValue<{ pick: () => void }, Promise<object>>(read)
    // @ts-expect-error A list's empty slot would come back as null
    oncePerRequestByValue<{ ids: (string | undefined)[] }, Promise<object>>(read)
    interface ByInterface {
      limit: number
    }
    // @ts-expect-error An interface has no index signature, so a query's type is a type alias
    oncePerRequestByValue<ByInterface, Promise<object>>(read)

    const memo = oncePerRequestByValue<
      { ids: string[]; limit: number; after?: { id: string } | null; all: boolean },
      Promise<object>
    >(read)
    expect(memo).toBeTypeOf('function')
  })

  it('refuses at run time a value JSON would change, should a cast slip one past the type', () => {
    const read = vi.fn(async (query: unknown) => query)
    const memo = oncePerRequestByValue(read as (query: Record<string, never>) => Promise<unknown>)
    const notJson: unknown[] = [
      { on: new Date('2026-12-12') },
      { seen: new Map() },
      { total: 1n },
      { limit: Number.NaN },
      { limit: Number.POSITIVE_INFINITY },
      { ids: ['a', undefined] },
      { ids: new Array<string>(2).fill('a', 1) },
      { pick: () => 'a' },
      { kind: Symbol('a') },
    ]

    for (const query of notJson) {
      expect(() => memo(query as Record<string, never>)).toThrow(TypeError)
    }
    expect(read).not.toHaveBeenCalled()
  })

  it('refuses fields JSON would drop, which would let two different questions share a read', () => {
    const read = vi.fn(async (query: unknown) => query)
    const memo = oncePerRequestByValue(read as (query: Record<string, never>) => Promise<unknown>)
    const withSymbolKey = { limit: 3, [Symbol('scope')]: 'mine' }
    const withHiddenField = Object.defineProperty({ limit: 3 }, 'scope', { value: 'mine' })
    const listWithExtra = Object.assign(['a', 'b'], { scope: 'mine' })
    const listWithSymbol = Object.assign(['a'], { [Symbol('scope')]: 'mine' })
    class Ids extends Array<string> {}
    const listOfAClass = Ids.from(['a'])
    // An empty slot and an extra field together leave the count of keys right.
    const holeAndExtra = Object.assign(new Array<string>(2).fill('a', 1), { scope: 'mine' })

    for (const query of [
      withSymbolKey,
      withHiddenField,
      { ids: listWithExtra },
      { ids: listWithSymbol },
      { ids: listOfAClass },
      { ids: holeAndExtra },
    ]) {
      expect(() => memo(query as unknown as Record<string, never>)).toThrow(TypeError)
    }
    expect(read).not.toHaveBeenCalled()
  })

  it('refuses a query that refers to itself, with a TypeError rather than a stack overflow', () => {
    const read = vi.fn(async (query: unknown) => query)
    const memo = oncePerRequestByValue(read as (query: Record<string, never>) => Promise<unknown>)
    const loop: Record<string, unknown> = { limit: 3 }
    loop.self = loop
    const list: unknown[] = ['a']
    list.push(list)

    expect(() => memo(loop as Record<string, never>)).toThrow(TypeError)
    expect(() => memo({ ids: list } as unknown as Record<string, never>)).toThrow(TypeError)
    expect(read).not.toHaveBeenCalled()
  })

  it('accepts the same object twice in one query, which is no loop', async () => {
    const read = vi.fn(async (query: unknown) => query)
    const memo = oncePerRequestByValue(read as (query: Record<string, never>) => Promise<unknown>)
    const window = { from: '2026-12-12' }

    await memo({ a: window, b: window } as unknown as Record<string, never>)

    expect(read).toHaveBeenCalledWith({ a: window, b: window })
  })

  it('refuses a query nested deeper than a query needs, with a TypeError rather than a stack overflow', () => {
    const read = vi.fn(async (query: unknown) => query)
    const memo = oncePerRequestByValue(read as (query: Record<string, never>) => Promise<unknown>)
    let deep: unknown = 'leaf'
    for (let level = 0; level < 100_000; level += 1) deep = [deep]
    let fine: unknown = 'leaf'
    for (let level = 0; level < 10; level += 1) fine = { inner: fine }

    expect(() => memo({ deep } as unknown as Record<string, never>)).toThrow(TypeError)
    expect(() => memo(fine as Record<string, never>)).not.toThrow()
  })

  it('names no value of the query when it refuses one', () => {
    const memo = oncePerRequestByValue(async (query: Record<string, never>) => query)
    const loop: Record<string, unknown> = { email: 'visitor@example.com' }
    loop.self = loop
    const refused = [
      { email: 'visitor@example.com', on: new Date() },
      { email: 'visitor@example.com', [Symbol('secret')]: 'hidden' },
      loop,
    ]

    for (const query of refused) {
      expect(() => memo(query as unknown as Record<string, never>)).toThrow(
        expect.objectContaining({ message: expect.not.stringContaining('visitor') }),
      )
    }
  })

  it('reads -0 as 0, the same number to ===, so both share one read', async () => {
    const read = vi.fn(async (query: { offset: number }) => query.offset)
    const memo = oncePerRequestByValue(read)

    await memo({ offset: -0 })
    const answer = await memo({ offset: 0 })

    expect(read).toHaveBeenCalledOnce()
    expect(Object.is(answer, 0)).toBe(true)
  })
})
