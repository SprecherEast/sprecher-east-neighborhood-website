import { describe, expect, it } from 'vitest'

import { RULES } from './model.mjs'

describe('the rules of section 2', () => {
  // Status as the record's section 2 states it: E is enforced; B is baselined; P (partly) and N are new.
  const EXPECTED = {
    G1: 'enforced',
    G2: 'enforced',
    G3: 'enforced',
    G4: 'enforced',
    G5: 'enforced',
    G6: 'baselined',
    G7: 'baselined',
    G8: 'enforced',
    G9: 'baselined',
    G10: 'baselined',
    L1: 'baselined',
    L2: 'new',
    L3: 'baselined',
    L4: 'baselined',
    L5: 'enforced',
    L6: 'baselined',
    L7: 'new',
    L8: 'new',
    L9: 'enforced',
    L10: 'baselined',
    L11: 'enforced',
    L12: 'baselined',
    L13: 'enforced',
    D1: 'enforced',
    D2: 'new',
    D3: 'new',
  }

  it('has every rule id, once, with the status the record gives it', () => {
    expect(RULES.map((r) => r.id)).toEqual(Object.keys(EXPECTED))
    for (const r of RULES)
      expect({ id: r.id, status: r.status }).toEqual({ id: r.id, status: EXPECTED[r.id] })
  })

  it('gives every rule a title, a source, a target and an import kind', () => {
    for (const r of RULES) {
      expect(r.title.length, r.id).toBeGreaterThan(10)
      expect(r.from, r.id).toBeTruthy()
      expect(r.to, r.id).toBeTruthy()
      expect(['import', 'text', 'data'], r.id).toContain(r.kind)
    }
  })

  it('gives every new or baselined rule a replacement, and no enforced rule one', () => {
    for (const r of RULES) {
      if (r.status !== 'enforced') expect(r.replacement?.length, r.id).toBeGreaterThan(10)
      else expect(r.replacement, r.id).toBeNull()
    }
  })

  it('marks the partly enforced rules', () => {
    expect(RULES.filter((r) => r.partly).map((r) => r.id)).toEqual(['L7'])
  })

  it('does not list the rich-text adapter item (26) on G9, since the adapter is an allowed place', () => {
    expect(RULES.find((r) => r.id === 'G9').items).not.toContain(26)
  })
})
