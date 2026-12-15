import { describe, expect, it } from 'vitest'

import { parseSearchQuery } from './search'

describe('parseSearchQuery', () => {
  it('takes the query from the address, without spaces around it', () => {
    expect(parseSearchQuery('  council ')).toBe('council')
  })

  it('takes the first query when the address repeats it (?q=a&q=b)', () => {
    expect(parseSearchQuery(['park', 'council'])).toBe('park')
  })

  it('treats a missing query, or one of only spaces, as no query', () => {
    expect(parseSearchQuery(undefined)).toBe('')
    expect(parseSearchQuery('   ')).toBe('')
    expect(parseSearchQuery([])).toBe('')
  })
})
