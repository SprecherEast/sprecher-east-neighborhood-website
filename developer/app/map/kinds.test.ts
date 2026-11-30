import { describe, expect, it } from 'vitest'

import { KINDS, kindByKey, kindOf } from './kinds'

describe('kinds', () => {
  it('gives every kind a colour no other kind has', () => {
    const tokens = KINDS.map((kind) => kind.token)
    expect(new Set(tokens).size).toBe(tokens.length)
  })

  it('never colours a kind amber, which means a warning', () => {
    expect(KINDS.map((kind) => kind.token)).not.toContain('warning')
  })

  it('puts each node type the scanner writes in a kind', () => {
    expect(kindOf('module').key).toBe('area')
    expect(kindOf('collection').key).toBe('data')
    expect(kindOf('ci-workflow').key).toBe('rule')
    expect(kindOf('note').key).toBe('doc')
  })

  it('calls a type it has never heard of "Other"', () => {
    expect(kindOf('brand-new').key).toBe('other')
    expect(kindByKey('nonsense').key).toBe('other')
  })
})
