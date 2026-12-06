import { describe, expect, it } from 'vitest'

import { foldEntries, VIEW_CAP, type Entry } from './disclosure'
import type { MapModel } from './model'

/** MOCKUP (#1708): what one opened node shows, folded to at most the cap. */
const modelOf = (types: string[]) =>
  ({
    nodes: types.map((type, i) => ({ id: `${type}:${i}`, type, name: `${type} ${i}` })),
  }) as unknown as MapModel

const labels = (entries: Entry[]) => entries.map((e) => ('fold' in e ? e.fold.label : e.part))

describe('foldEntries', () => {
  it('shows every part while they fit', () => {
    const model = modelOf(Array(VIEW_CAP).fill('screen'))
    expect(foldEntries(model, [...model.nodes.keys()], () => 0, 'c:a')).toHaveLength(VIEW_CAP)
  })

  it('folds the pages before the layers, so an area opens to its layers, its note and one group of pages', () => {
    const types = [...Array(6).fill('layer'), 'note', ...Array(8).fill('screen')]
    const model = modelOf(types)
    const holds = (p: number) => types[p] === 'layer'
    const out = foldEntries(model, [...types.keys()], () => 0, 'c:a', VIEW_CAP, holds)
    expect(out).toHaveLength(8)
    expect(labels(out)).toEqual([0, 1, 2, 3, 4, 5, 6, 'Screens'])
  })

  it('keeps the most connected of one type and folds the rest into "N more", under the cap', () => {
    const model = modelOf(Array(20).fill('decision'))
    const out = foldEntries(model, [...model.nodes.keys()], (p) => p, 'c:a')
    expect(out).toHaveLength(VIEW_CAP)
    expect(labels(out).at(-1)).toBe('9 more decisions')
    expect(labels(out)[0]).toBe(19)
  })

  it('never folds the structure whole: a folder type over the cap keeps its most connected and folds the rest', () => {
    const types = ['note', ...Array(15).fill('feature')]
    const model = modelOf(types)
    const holds = (p: number) => types[p] === 'feature'
    const out = foldEntries(
      model,
      [...types.keys()],
      (p) => (p === 0 ? 99 : p),
      'c:a',
      VIEW_CAP,
      holds,
    )
    expect(out).toHaveLength(VIEW_CAP)
    expect(labels(out).at(-1)).toBe('5 more features')
  })

  it('never folds a type whole when that leaves the view under half the cap', () => {
    const types = ['group', ...Array(25).fill('guideline')]
    const model = modelOf(types)
    const out = foldEntries(model, [...types.keys()], (p) => (p === 0 ? 99 : p), 'c:a')
    expect(out).toHaveLength(VIEW_CAP)
    expect(labels(out).at(-1)).toBe('15 more guidelines')
  })

  it('names a set by the word given for it', () => {
    const model = modelOf(Array(15).fill('group'))
    const out = foldEntries(
      model,
      [...model.nodes.keys()],
      () => 0,
      'c:a',
      VIEW_CAP,
      undefined,
      () => 'categories',
    )
    expect(labels(out).at(-1)).toBe('4 more categories')
  })
})
