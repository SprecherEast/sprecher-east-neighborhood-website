import { describe, expect, it } from 'vitest'

import {
  callsRefusedTool,
  firstMissingScope,
  narrowAccess,
  parseRequestedScopes,
  scopeConflict,
  scopesGranting,
  separateScopes,
} from './scopes'
import { CEILING, NO_TOOLS } from './scopes.fixtures'

/**
 * The `review` scope (#2044): a separate reviewer reads the waiting drafts and records its judgment,
 * and is never also one that files, publishes or reads who filed a draft. The other scopes' rules are in `scopes.test.ts`.
 */

describe('the review scope', () => {
  it('offers only the two review tools, with no collection box, to an OAuth client', () => {
    const access = narrowAccess(CEILING, ['review'], 'oauth')
    expect(access['payload-mcp-tool']).toEqual({
      ...NO_TOOLS,
      findReviewQueue: true,
      recordReview: true,
    })
    const { 'payload-mcp-tool': _tools, ...collections } = access
    expect(Object.values(collections).flatMap((value) => Object.values(value))).not.toContain(true)
  })

  it('offers an API key holding it nothing, since only an OAuth reviewer’s review counts (#1976)', () => {
    expect(narrowAccess(CEILING, ['read', 'review'], 'key')['payload-mcp-tool']).toEqual({
      ...NO_TOOLS,
    })
  })

  it.each(['findReviewQueue', 'recordReview'])(
    'refuses an API key’s call to %s outright, and not a client’s',
    (tool) => {
      expect(callsRefusedTool([tool], 'key')).toBe(true)
      expect(callsRefusedTool([tool], 'oauth')).toBe(false)
    },
  )

  it('is the only scope that offers them, so suggest alone never does', () => {
    expect(scopesGranting('findReviewQueue')).toEqual(['review'])
    expect(scopesGranting('recordReview')).toEqual(['review'])
    expect(narrowAccess(CEILING, ['read', 'suggest', 'runs'])['payload-mcp-tool']).toMatchObject({
      findReviewQueue: false,
      recordReview: false,
    })
    expect(firstMissingScope(['recordReview'], ['read', 'suggest'])).toBe('review')
  })

  it('is asked for like any scope', () => {
    expect(parseRequestedScopes('review read')).toEqual({ ok: true, scopes: ['read', 'review'] })
  })
})

describe('setDraftPictures', () => {
  it('belongs to suggest alone, for a key as for a client', () => {
    expect(scopesGranting('setDraftPictures')).toEqual(['suggest'])
    expect(narrowAccess(CEILING, ['suggest'], 'key')['payload-mcp-tool']).toMatchObject({
      setDraftPictures: true,
    })
    expect(narrowAccess(CEILING, ['publish', 'review'], 'oauth')['payload-mcp-tool']).toMatchObject(
      { setDraftPictures: false },
    )
  })
})

describe('scopeConflict', () => {
  it('refuses review with suggest, publish or runs, naming what clashes', () => {
    expect(scopeConflict(['read', 'review', 'suggest'])).toMatch(/with suggest:/)
    expect(scopeConflict(['review', 'publish'])).toMatch(/with publish:/)
    expect(scopeConflict(['read', 'runs', 'review'])).toMatch(/with runs:/)
    expect(scopeConflict(['review', 'suggest', 'publish'])).toMatch(/with suggest or publish:/)
    expect(scopeConflict(['review', 'runs', 'publish', 'suggest'])).toMatch(
      /with suggest, publish or runs:/,
    )
  })

  it('allows review with read alone, and every set without review', () => {
    expect(scopeConflict(['review'])).toBeNull()
    expect(scopeConflict(['read', 'review'])).toBeNull()
    expect(scopeConflict(['read', 'suggest', 'publish', 'runs'])).toBeNull()
    expect(scopeConflict([])).toBeNull()
  })
})

describe('separateScopes', () => {
  it('drops review when it is held with suggest, publish or runs, and keeps the rest (fails closed)', () => {
    expect(separateScopes(['read', 'suggest', 'review'])).toEqual(['read', 'suggest'])
    expect(separateScopes(['read', 'runs', 'review'])).toEqual(['read', 'runs'])
    expect(separateScopes(['read', 'publish', 'runs', 'review'])).toEqual([
      'read',
      'publish',
      'runs',
    ])
  })

  it('leaves a separate set as it is', () => {
    expect(separateScopes(['read', 'review'])).toEqual(['read', 'review'])
    expect(separateScopes(['read', 'suggest', 'runs'])).toEqual(['read', 'suggest', 'runs'])
    expect(separateScopes(['review'])).toEqual(['review'])
  })
})
