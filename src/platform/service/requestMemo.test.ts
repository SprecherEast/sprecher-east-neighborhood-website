import { describe, expect, it, vi } from 'vitest'

// React's `cache` only remembers inside a server request, so the tests stand in a memo with its
// rule: the same arguments (compared by identity, as React does) give the first answer back.
vi.mock('react', () => ({
  cache: <A extends unknown[], R>(fn: (...args: A) => R) => {
    const seen = new Map<unknown, R>()
    return (...args: A) => {
      const key = args[0]
      if (!seen.has(key)) seen.set(key, fn(...args))
      return seen.get(key) as R
    }
  },
}))

import { oncePerRequest, oncePerRequestByValue } from './requestMemo'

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

  it('does not swallow a failed read', async () => {
    const memo = oncePerRequest(async (slug: string) => Promise.reject(new Error(`no ${slug}`)))

    await expect(memo('a')).rejects.toThrow('no a')
  })
})

describe('oncePerRequestByValue', () => {
  it('runs once for two equal objects, however they were made', async () => {
    const read = vi.fn(async (query: { from: string; limit: number }) => [query.limit])
    const memo = oncePerRequestByValue(read)

    await memo({ from: '2026-12-12', limit: 3 })
    await memo({ from: '2026-12-12', limit: 3 })

    expect(read).toHaveBeenCalledOnce()
  })

  it('runs again for an object that differs in any value', async () => {
    const read = vi.fn(async (query: { from: string; limit: number }) => [query.limit])
    const memo = oncePerRequestByValue(read)

    await memo({ from: '2026-12-12', limit: 3 })
    await memo({ from: '2026-12-12', limit: 4 })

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
})
