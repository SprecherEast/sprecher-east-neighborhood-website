import { describe, expect, it } from 'vitest'

import { firstMissingScope, narrowAccess, readsEveryRun, scopesGranting, SCOPES } from './scopes'
import { CEILING } from './scopes.fixtures'

/**
 * The `runs` scope (#1698): a trusted client reads every agent's run log and writes nothing. The
 * other scopes' rules are in `scopes.test.ts`.
 */

describe('the runs scope', () => {
  it('is a scope of its own, after the first three', () => {
    expect(SCOPES).toEqual(['read', 'suggest', 'publish', 'runs', 'review'])
  })

  it('only finds runs: no write, no tool, no content', () => {
    const access = narrowAccess(CEILING, ['runs'], 'oauth')
    expect(access.agentRuns).toEqual({ find: true, create: false, update: false, delete: false })
    const { agentRuns: _runs, ...rest } = access
    expect(Object.values(rest).flatMap((value) => Object.values(value))).not.toContain(true)
  })

  it('never lets it create, change or delete events, posts or categories', () => {
    const access = narrowAccess(CEILING, ['runs'])
    for (const key of ['events', 'posts', 'categories'] as const) {
      expect(access[key]).toMatchObject({ create: false, update: false, delete: false })
    }
  })

  it('is what reads every agent’s runs, and nothing else is', () => {
    expect(readsEveryRun(['runs'])).toBe(true)
    expect(readsEveryRun(['read', 'suggest', 'publish'])).toBe(false)
    expect(readsEveryRun([])).toBe(false)
  })

  it('lets either scope that offers a tool call it', () => {
    expect(scopesGranting('findAgentRuns')).toEqual(['suggest', 'runs'])
    expect(firstMissingScope(['findAgentRuns'], ['runs'])).toBeNull()
    expect(firstMissingScope(['findAgentRuns'], ['suggest'])).toBeNull()
    expect(firstMissingScope(['findAgentRuns'], ['read'])).toBe('suggest')
    expect(firstMissingScope(['updateAgentRuns'], ['runs'])).toBe('suggest')
  })
})
