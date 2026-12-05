import { describe, expect, it } from 'vitest'

import { RULES, importFact, markOf, rulesBroken } from './model.mjs'

const imported = (file, specifier, resolved = null) =>
  importFact(file, { specifier, resolved, typeOnly: false })
const ids = (fact) => rulesBroken(fact).map((rule) => rule.id)

describe('the rule matchers (record 3.3, steps 3 and 4)', () => {
  it('gives every new rule a matcher and no enforced rule one', () => {
    const matched = RULES.filter((rule) => rule.match).map((rule) => rule.id)
    expect(matched).toEqual(RULES.filter((rule) => rule.status === 'new').map((rule) => rule.id))
  })

  it('marks each rule as the record does: E enforced, P partly, N new', () => {
    const mark = (id) => markOf(RULES.find((rule) => rule.id === id))
    expect([mark('G1'), mark('G6'), mark('L4')]).toEqual(['E', 'P', 'N'])
  })

  it('leaves out build guards and local files the compiler could not resolve', () => {
    expect(imported('src/modules/events/data/queries.ts', 'server-only')).toBeNull()
    expect(imported('src/modules/events/ui/Card.tsx', './card.css')).toBeNull()
  })

  it('reads a resolved file as its place in the model, and a package as its family', () => {
    const fact = imported(
      'src/modules/events/use-cases/a.ts',
      '../data/queries',
      'src/modules/events/data/queries.ts',
    )
    expect(fact.to).toMatchObject({
      group: 'business',
      area: 'events',
      layer: 'data/',
      family: null,
    })
    expect(imported('src/platform/lib/a.ts', 'node:crypto').to.family).toBe('node')
    expect(
      imported('src/payload.config.ts', '@payload-config', 'src/payload.config.ts').to.family,
    ).toBe('payload')
  })

  it('counts nothing from the seed, the permanent exception', () => {
    expect(
      ids(imported('src/endpoints/seed/home.ts', '@/payload-types', 'src/payload-types.ts')),
    ).toEqual([])
  })

  it('names every rule a connection breaks, not only the first', () => {
    const fact = imported(
      'src/modules/site/use-cases/getPageBySlug.ts',
      '@/payload-types',
      'src/payload-types.ts',
    )
    expect(ids(fact)).toEqual(['G9', 'L3'])
  })
})
