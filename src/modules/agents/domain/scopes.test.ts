import { describe, expect, it } from 'vitest'

import {
  AREA_TOOLS,
  callsRefusedTool,
  effectiveScopes,
  firstMissingScope,
  grantFor,
  grantsOperation,
  grantsTool,
  isExpired,
  ITEM_KINDS,
  OPERATIONS,
  parseRequestedScopes,
  recordAllows,
  requiredScope,
  scopeList,
  scopesOf,
  SCOPES,
  toolCallNames,
} from './scopes'

const NOW = new Date('2026-11-27T12:00:00Z')

describe('what each scope grants, in the area’s words', () => {
  it('read finds published events, posts and categories, and nothing else', () => {
    for (const kind of ['events', 'posts', 'categories'] as const) {
      expect(grantsOperation(['read'], kind, 'find')).toBe(true)
      for (const operation of ['create', 'update', 'delete'] as const) {
        expect(grantsOperation(['read'], kind, operation)).toBe(false)
      }
    }
    expect(grantsOperation(['read'], 'agent-runs', 'find')).toBe(false)
    expect(AREA_TOOLS.filter((tool) => grantsTool(['read'], tool))).toEqual([])
  })

  it('suggest keeps its own run log, never deleting a run, and files with its tools, the two of the follow-ups list among them', () => {
    expect(OPERATIONS.filter((op) => grantsOperation(['suggest'], 'agent-runs', op))).toEqual([
      'find',
      'create',
      'update',
    ])
    expect(AREA_TOOLS.filter((tool) => grantsTool(['suggest'], tool))).toEqual([
      'submitSuggestion',
      'reportItem',
      'setDraftPictures',
      'findFollowUps',
      'saveFollowUps',
    ])
    expect(grantsOperation(['suggest'], 'events', 'find')).toBe(false)
  })

  it('publish gives the four tools on the owner’s word and no operation on any item', () => {
    expect(AREA_TOOLS.filter((tool) => grantsTool(['publish'], tool))).toEqual([
      'publishItem',
      'unpublishItem',
      'setPictures',
      'draftRevision',
    ])
    for (const kind of ITEM_KINDS) {
      expect(OPERATIONS.filter((op) => grantsOperation(['publish'], kind, op))).toEqual([])
    }
  })

  it('runs reads every run and does nothing else', () => {
    for (const kind of ITEM_KINDS) {
      const ops = OPERATIONS.filter((op) => grantsOperation(['runs'], kind, op))
      expect(ops).toEqual(kind === 'agent-runs' ? ['find'] : [])
    }
    expect(AREA_TOOLS.filter((tool) => grantsTool(['runs'], tool))).toEqual([])
  })

  it('review gives the two reviewer’s tools and no operation on any item', () => {
    expect(AREA_TOOLS.filter((tool) => grantsTool(['review'], tool))).toEqual([
      'findReviewQueue',
      'recordReview',
    ])
    for (const kind of ITEM_KINDS) {
      expect(OPERATIONS.filter((op) => grantsOperation(['review'], kind, op))).toEqual([])
    }
  })

  it('reaches these kinds of item and these tools, and no others', () => {
    expect(ITEM_KINDS).toEqual(['events', 'posts', 'categories', 'agent-runs'])
    expect(AREA_TOOLS).toHaveLength(11)
  })

  it('grants nothing for no scope or a name that is not a scope (fails closed)', () => {
    for (const scopes of [[], ['mcp'], ['admin'], ['Publish'], ['']]) {
      for (const kind of ITEM_KINDS) {
        expect(OPERATIONS.some((op) => grantsOperation(scopes, kind, op))).toBe(false)
      }
      expect(AREA_TOOLS.some((tool) => grantsTool(scopes, tool))).toBe(false)
    }
  })

  it('never lets any scope create, change or delete events, posts or categories', () => {
    for (const kind of ['events', 'posts', 'categories'] as const) {
      for (const operation of ['create', 'update', 'delete'] as const) {
        expect(grantsOperation([...SCOPES], kind, operation)).toBe(false)
      }
    }
    expect(grantsOperation([...SCOPES], 'agent-runs', 'delete')).toBe(false)
  })
})

describe('callsRefusedTool', () => {
  it('refuses an API key’s call to them outright, and nothing else (#1659)', () => {
    expect(callsRefusedTool(['publishItem'], 'key')).toBe(true)
    expect(callsRefusedTool(['findPosts', 'unpublishItem'], 'key')).toBe(true)
    expect(callsRefusedTool(['setPictures'], 'key')).toBe(true)
    expect(callsRefusedTool(['draftRevision'], 'key')).toBe(true)
    expect(callsRefusedTool(['submitSuggestion'], 'key')).toBe(false)
    expect(callsRefusedTool(['publishItem'], 'oauth')).toBe(false)
  })
})

describe('requiredScope and firstMissingScope', () => {
  it('names the scope each tool belongs to', () => {
    expect(requiredScope('findEvents')).toBe('read')
    expect(requiredScope('findCategories')).toBe('read')
    expect(requiredScope('submitSuggestion')).toBe('suggest')
    expect(requiredScope('createAgentRuns')).toBe('suggest')
    expect(requiredScope('publishItem')).toBe('publish')
    expect(requiredScope('unpublishItem')).toBe('publish')
  })

  it('knows no scope for an unknown tool or a content write the site never offers', () => {
    expect(requiredScope('createEvents')).toBeNull()
    expect(requiredScope('deleteEvents')).toBeNull()
    expect(requiredScope('somethingElse')).toBeNull()
  })

  it('finds the first scope a call needs that the client does not have', () => {
    expect(firstMissingScope(['findEvents'], ['read'])).toBeNull()
    expect(firstMissingScope(['findEvents', 'submitSuggestion'], ['read'])).toBe('suggest')
    expect(firstMissingScope(['submitSuggestion'], [])).toBe('suggest')
    expect(firstMissingScope(['unknownTool'], [])).toBeNull()
  })
})

describe('parseRequestedScopes', () => {
  it('defaults to the minimal set when nothing is asked', () => {
    expect(parseRequestedScopes(undefined)).toEqual({ ok: true, scopes: ['read'] })
    expect(parseRequestedScopes('  ')).toEqual({ ok: true, scopes: ['read'] })
  })

  it('reads a space separated list once each, in a fixed order', () => {
    expect(parseRequestedScopes('suggest read read')).toEqual({
      ok: true,
      scopes: ['read', 'suggest'],
    })
  })

  it('refuses a name that is not ours, wherever it sits in the list', () => {
    for (const raw of ['mcp', 'read admin', 'READ', 'read,suggest']) {
      expect(parseRequestedScopes(raw)).toEqual({ ok: false })
    }
  })

  it('reads publish like any scope, granted only when the client record holds it', () => {
    expect(parseRequestedScopes('publish read')).toEqual({ ok: true, scopes: ['read', 'publish'] })
    expect(grantFor(['read', 'publish'], ['read', 'suggest'])).toEqual(['read'])
    expect(grantFor(['read', 'publish'], ['read', 'publish'])).toEqual(['read', 'publish'])
  })
})

describe('grantFor', () => {
  it('grants only what is asked and the client record allows', () => {
    expect(grantFor(['read', 'suggest'], ['read'])).toEqual(['read'])
    expect(grantFor(['read'], ['read', 'suggest'])).toEqual(['read'])
    expect(grantFor(['suggest'], ['read'])).toEqual([])
  })

  it('ignores record values that are not scopes', () => {
    expect(grantFor(['read'], ['read', 'mcp', 'admin'])).toEqual(['read'])
  })
})

describe('recordAllows', () => {
  it('allows a request only when the record covers every scope it names', () => {
    expect(recordAllows(['read'], ['read', 'suggest'])).toBe(true)
    expect(recordAllows(['read', 'suggest'], ['read', 'suggest'])).toBe(true)
    expect(recordAllows(['read', 'suggest'], ['read'])).toBe(false)
  })

  it('refuses an empty request and a name that is not a scope', () => {
    expect(recordAllows([], ['read'])).toBe(false)
    expect(recordAllows(['read', 'mcp'], ['read', 'mcp'])).toBe(false)
    expect(recordAllows(['read', 'publish'], ['read'])).toBe(false)
  })
})

describe('scopeList', () => {
  it('reads a space-separated scope value, skipping empty parts', () => {
    expect(scopeList('read  suggest')).toEqual(['read', 'suggest'])
    expect(scopeList('')).toEqual([])
    expect(scopeList(null)).toEqual([])
  })
})

describe('effectiveScopes', () => {
  it('is the overlap of the client record and the token, so a narrowed record applies at once', () => {
    expect(effectiveScopes(['read', 'suggest'], ['read', 'suggest'])).toEqual(['read', 'suggest'])
    expect(effectiveScopes(['read'], ['read', 'suggest'])).toEqual(['read'])
    expect(effectiveScopes(['read', 'suggest'], ['read'])).toEqual(['read'])
    expect(effectiveScopes([], ['read'])).toEqual([])
  })

  it('never produces a name that is not a scope', () => {
    expect(effectiveScopes(['mcp', 'admin'], ['mcp', 'admin'])).toEqual([])
    expect(effectiveScopes(['read'], ['read', 'publish'])).toEqual(['read'])
  })
})

describe('scopesOf', () => {
  it('keeps only scope names, and nothing from a value that is not a list', () => {
    expect(scopesOf(['suggest', 'mcp', 'read'])).toEqual(['read', 'suggest'])
    expect(scopesOf(null)).toEqual([])
    expect(scopesOf('read')).toEqual([])
  })
})

describe('toolCallNames', () => {
  const call = (name: unknown) => ({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name },
  })

  it('reads the tool of a call', () => {
    expect(toolCallNames(call('findEvents'))).toEqual(['findEvents'])
  })

  it('reads every call of a batch and ignores other methods', () => {
    expect(
      toolCallNames([call('findEvents'), { method: 'tools/list' }, call('reportItem')]),
    ).toEqual(['findEvents', 'reportItem'])
  })

  it('reads nothing from anything else', () => {
    for (const body of [null, 'x', 3, {}, { method: 'tools/call' }, call(7), [null]]) {
      expect(toolCallNames(body)).toEqual([])
    }
  })
})

describe('isExpired', () => {
  it('is false with no expiry, before it, and true at and after it', () => {
    expect(isExpired(null, NOW)).toBe(false)
    expect(isExpired(undefined, NOW)).toBe(false)
    expect(isExpired('2026-11-28T00:00:00Z', NOW)).toBe(false)
    expect(isExpired('2026-11-27T12:00:00Z', NOW)).toBe(true)
    expect(isExpired(new Date('2026-11-01T00:00:00Z'), NOW)).toBe(true)
  })

  it('counts an unreadable date as expired, never as no expiry', () => {
    expect(isExpired('not a date', NOW)).toBe(true)
  })
})
