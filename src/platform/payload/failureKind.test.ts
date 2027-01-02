import { describe, expect, it } from 'vitest'

import { failureKind } from './failureKind'

/** What a log says of a failed read: its kind, and nothing the query or a row held. */
describe('failureKind', () => {
  it('names the class, and the code of the database error it wraps', () => {
    const busy = Object.assign(new Error('database is locked'), { code: 'SQLITE_BUSY' })
    const query = new Error('Failed query: select … params: ana@example.com', { cause: busy })
    expect(failureKind(query)).toBe('Error SQLITE_BUSY')
    expect(failureKind(new TypeError('ana@example.com'))).toBe('TypeError')
  })

  it('counts several failures in one, and names each kind once', () => {
    const busy = () => Object.assign(new Error('ana@example.com'), { code: 'SQLITE_BUSY' })
    const all = new AggregateError([busy(), busy(), new TypeError('x')], 'ana@example.com')
    expect(failureKind(all)).toBe('3 failures: Error SQLITE_BUSY, TypeError')
  })

  it('never repeats a code that is not a plain code, or something thrown that is no error', () => {
    const odd = Object.assign(new Error('x'), { code: 'ana@example.com' })
    expect(failureKind(odd)).toBe('Error')
    expect(failureKind('ana@example.com')).toBe('Error')
    expect(failureKind(null)).toBe('Error')
  })
})
