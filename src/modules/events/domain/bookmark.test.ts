import { describe, expect, it } from 'vitest'

import { toEventBookmark } from './bookmark'

const BOOKMARK = '2026-10-19T00:00:00.000Z|42'

describe('toEventBookmark (#125)', () => {
  it('takes back the bookmark a page returned', () => {
    expect(toEventBookmark(BOOKMARK)).toBe(BOOKMARK)
  })

  it.each<[string, unknown]>([
    ['a page number', 2],
    ['a date that doesn’t exist', '2026-02-30T00:00:00.000Z|1'],
    ['an extra field', `${BOOKMARK}|1`],
    ['one that is too long', `${BOOKMARK}${'0'.repeat(64)}`],
    ['a query object', { date: { exists: true } }],
  ])('refuses %s', (_label, value) => {
    expect(toEventBookmark(value)).toBeNull()
  })
})
