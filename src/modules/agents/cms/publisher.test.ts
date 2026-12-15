import { describe, expect, it } from 'vitest'

import { describePass } from './publisher'

/* The publisher's job logs one line a pass (#1976): counts and review ids, never an item's text. */

describe('the log line', () => {
  it('names counts and review ids only', () => {
    expect(describePass({ published: ['4'], held: ['5', '6'], waiting: [], stopped: null })).toBe(
      'Publisher: published 1 (reviews 4); held 2 (reviews 5, 6); waiting 0',
    )
    expect(describePass({ published: [], held: [], waiting: [], stopped: 'switch-off' })).toBe(
      'Publisher: published 0; held 0; waiting 0; stopped: switch-off',
    )
  })
})
