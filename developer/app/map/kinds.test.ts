import { describe, expect, it } from 'vitest'

import { KINDS, kindByKey, kindOf, partLabel, typeTag } from './kinds'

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

describe('typeTag', () => {
  it('calls a node type by one word, the same in search and in the details', () => {
    expect(typeTag('collection')).toBe('table')
    expect(typeTag('global')).toBe('table')
    expect(typeTag('shared-component')).toBe('component')
    expect(typeTag('process-doc')).toBe('process')
  })

  it('tags the site, the architecture groups, the folders and the modules in decision 0026’s words', () => {
    expect(typeTag('site')).toBe('site')
    expect(typeTag('architecture-group')).toBe('group')
    // decision 0026's vocabulary: a folder of documents is a folder, a module a business area
    expect(typeTag('group')).toBe('folder')
    expect(typeTag('module')).toBe('business area')
  })
})

describe('partLabel', () => {
  it('adds the kind to a part named like its area or its domain, and to no other', () => {
    const note = { name: 'App shell', type: 'note' }
    expect(partLabel(note, 'Routes and layouts', 'App shell')).toBe('App shell (note)')
    expect(partLabel(note, 'App shell')).toBe('App shell (note)')
    expect(partLabel({ name: 'Seed', type: 'note' }, 'Routes and layouts', 'App shell')).toBe(
      'Seed',
    )
  })
})

describe('the vocabulary', () => {
  it('names the kind of tables and blocks as the search tags and the layer switch do, never content types', () => {
    const data = KINDS.find((k) => k.key === 'data')
    expect(data?.label).toBe('Tables and blocks')
    expect(typeTag('collection')).toBe('table')
  })
})
