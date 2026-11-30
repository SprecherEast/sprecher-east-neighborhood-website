import { describe, expect, it } from 'vitest'

import { chooseLabels, labelWanted, shorten } from './labels'

const box = (id: number, x: number, y: number, priority: number) => ({
  id,
  x,
  y,
  w: 60,
  h: 14,
  priority,
})

describe('chooseLabels', () => {
  it('keeps the more important of two labels that would overlap', () => {
    expect(chooseLabels([box(1, 0, 0, 1), box(2, 30, 4, 5)])).toEqual([2])
  })
  it('keeps labels that do not touch, in any order', () => {
    expect(chooseLabels([box(1, 0, 0, 1), box(2, 100, 0, 1)]).sort()).toEqual([1, 2])
  })
  it('always keeps a label that must show, even over another', () => {
    expect(chooseLabels([box(1, 0, 0, 1), { ...box(2, 10, 2, 0), must: true }]).sort()).toEqual([2])
  })
})

describe('labelWanted', () => {
  it('shows the root and modules always, groups from a middle zoom, everything when close', () => {
    expect(labelWanted({ depth: 0, ring: true }, 0.1)).toBe(true)
    expect(labelWanted({ depth: 1, ring: true }, 0.1)).toBe(true)
    // a single part at the first level (an endpoint, say) is named only when close, like any other part
    expect(labelWanted({ depth: 1, ring: false }, 0.1)).toBe(false)
    expect(labelWanted({ depth: 1, ring: false }, 1.2)).toBe(true)
    expect(labelWanted({ depth: 3, ring: true }, 0.2)).toBe(false)
    expect(labelWanted({ depth: 3, ring: true }, 0.5)).toBe(true)
    expect(labelWanted({ depth: 3, ring: false }, 0.5)).toBe(false)
    expect(labelWanted({ depth: 3, ring: false }, 1.2)).toBe(true)
  })
})

describe('shorten', () => {
  it('cuts a long name with an ellipsis and leaves a short one', () => {
    expect(shorten('abc', 10)).toBe('abc')
    expect(shorten('abcdefghijklmnop', 8)).toBe('abcdefg…')
  })
})
