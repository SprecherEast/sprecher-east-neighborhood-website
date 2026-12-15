import { describe, expect, it } from 'vitest'

import { describePass } from './publisher'

/* The publisher's job logs one line a pass (#1976): counts and review ids, never an item's text. */

describe('the log line', () => {
  it('names counts and review ids only', () => {
    const pass = { published: ['4'], held: ['5', '6'], waiting: [], recovered: [] }
    expect(describePass({ ...pass, stopped: null })).toBe(
      'Publisher: published 1 (reviews 4); held 2 (reviews 5, 6); waiting 0',
    )
    expect(describePass({ ...pass, published: [], held: [], stopped: 'switch-off' })).toBe(
      'Publisher: published 0; held 0; waiting 0; stopped: switch-off',
    )
  })

  it('names the claims a stopped pass left behind, settled or given back', () => {
    const pass = { published: [], held: [], waiting: [], recovered: ['7'], stopped: null }
    expect(describePass(pass)).toBe(
      'Publisher: published 0; held 0; waiting 0; claims left by a stopped pass 1 (reviews 7)',
    )
  })
})
