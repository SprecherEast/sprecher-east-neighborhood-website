import { describe, expect, it } from 'vitest'

import { firstMissingScope, readsEveryRun, scopesGranting, SCOPES } from './scopes'

/**
 * The `runs` scope (#1698): a trusted client reads every agent's run log and writes nothing. The
 * other scopes' rules are in `scopes.test.ts`, and the plugin's boxes it ticks in
 * `cms/pluginAccess.test.ts`.
 */

describe('the runs scope', () => {
  it('is a scope of its own, after the first three', () => {
    expect(SCOPES).toEqual(['read', 'suggest', 'publish', 'runs', 'review'])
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
