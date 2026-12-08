import { describe, expect, it } from 'vitest'

import { RULES } from './model.mjs'

describe('the rules of section 2', () => {
  // Status as the record's section 2 states it: E is enforced; P (partly) and N are new.
  const EXPECTED = {
    G1: 'enforced',
    G2: 'enforced',
    G3: 'enforced',
    G4: 'enforced',
    G5: 'enforced',
    G6: 'new',
    G7: 'new',
    G8: 'enforced',
    G9: 'new',
    G10: 'new',
    L1: 'new',
    L2: 'new',
    L3: 'new',
    L4: 'new',
    L5: 'enforced',
    L6: 'new',
    L7: 'new',
    L8: 'new',
    L9: 'enforced',
    L10: 'new',
    L11: 'enforced',
    L12: 'new',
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

  it('gives every new rule a replacement, and no enforced rule one', () => {
    for (const r of RULES) {
      if (r.status === 'new') expect(r.replacement?.length, r.id).toBeGreaterThan(10)
      else expect(r.replacement, r.id).toBeNull()
    }
  })

  it('marks the partly enforced rules', () => {
    expect(RULES.filter((r) => r.partly).map((r) => r.id)).toEqual([
      'G6',
      'L1',
      'L3',
      'L4',
      'L7',
      'L10',
      'L12',
    ])
  })

  it('does not list the rich-text adapter item (26) on G9, since the adapter is an allowed place', () => {
    expect(RULES.find((r) => r.id === 'G9').items).not.toContain(26)
  })
})
