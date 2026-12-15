import { describe, expect, it } from 'vitest'

import { describeLiveChecks, describePass } from './publisher'

/* The publisher's job logs one line a pass (#1976): counts and review ids, never an item's text. */

describe('the log line', () => {
  it('names counts and review ids only', () => {
    const pass = {
      published: ['4'],
      held: ['5', '6'],
      waiting: [],
      recovered: [],
      liveUnreviewed: [],
    }
    expect(describePass({ ...pass, stopped: null })).toBe(
      'Publisher: published 1 (reviews 4); held 2 (reviews 5, 6); waiting 0',
    )
    expect(describePass({ ...pass, published: [], held: [], stopped: 'switch-off' })).toBe(
      'Publisher: published 0; held 0; waiting 0; stopped: switch-off',
    )
  })

  it('names the claims a stopped pass left behind, settled or given back', () => {
    const pass = { published: [], held: [], waiting: [], recovered: ['7'], liveUnreviewed: [] }
    expect(describePass({ ...pass, stopped: null })).toBe(
      'Publisher: published 0; held 0; waiting 0; claims left by a stopped pass 1 (reviews 7)',
    )
  })

  it('names the reviews whose item is live with a version not confirmed as the one reviewed', () => {
    const pass = { published: [], held: [], waiting: [], recovered: [], liveUnreviewed: ['8'] }
    expect(describePass({ ...pass, stopped: null })).toBe(
      'Publisher: published 0; held 0; waiting 0; live, not confirmed as reviewed 1 (reviews 8)',
    )
  })
})

describe('the live check’s log line (#1977)', () => {
  const NONE = { unreachable: [], notTakenBack: [], unchecked: [] }

  it('names counts and review ids only, each outcome', () => {
    expect(
      describeLiveChecks({ lands: ['4'], takenBack: ['5'], waiting: [], skipped: ['6'], ...NONE }),
    ).toBe(
      'Publisher live check: landed 1 (reviews 4); taken back 1 (reviews 5); waiting 0; skipped 1 (reviews 6)',
    )
  })

  it('names what staff must look at: a site not reached, a take-back not saved, an item not read', () => {
    const pass = { lands: [], takenBack: [], waiting: [], skipped: [] }
    expect(
      describeLiveChecks({ ...pass, unreachable: ['7'], notTakenBack: ['8'], unchecked: ['9'] }),
    ).toBe(
      'Publisher live check: landed 0; taken back 0; waiting 0; skipped 0; its page on the site not reached 1 (reviews 7); not taken back, the site would not save it 1 (reviews 8); not read by its last try 1 (reviews 9)',
    )
  })
})
