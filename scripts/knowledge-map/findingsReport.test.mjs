import { describe, expect, it } from 'vitest'

import { findingsReport } from './findingsReport.mjs'

const finding = (rule, file, location, extra = {}) => ({
  rule,
  mark: 'N',
  file,
  location,
  target: 'x',
  quickFix: false,
  group: 'business',
  area: 'news',
  ...extra,
})

describe('findingsReport', () => {
  const lines = findingsReport([
    finding('L4', 'a.ts', 'a1'),
    finding('L3', 'a.ts', 'a1'),
    finding('L3', 'a.ts', 'a2', { target: 'server-only', quickFix: true }),
    finding('G9', 'b.ts', 'b1', { group: 'kernel', area: 'lib' }),
    finding('L4', 'c.ts', 'c1', { area: 'events' }),
    finding('G7', 'r.ts', 'r1', { group: 'design', area: 'ui' }),
  ])

  it('gives violations and distinct locations side by side, with how many are quick fixes', () => {
    expect(lines[0]).toBe('To remove: 6 violations at 5 locations in 4 files (1 quick fix)')
  })

  it('has one line per rule in the record order', () => {
    expect(lines.slice(1, 5).map((line) => line.split(':')[0])).toEqual([
      '  G7 (N) 1 violation at 1 location in 1 file',
      '  G9 (N) 1 violation at 1 location in 1 file',
      '  L3 (N) 2 violations at 2 locations in 1 file (1 quick fix)',
      '  L4 (N) 2 violations at 2 locations in 2 files',
    ])
  })

  it('counts per area, largest first, with the quick fixes in each', () => {
    expect(lines[5]).toBe(
      '  By area: News 3 violations at 2 locations in 1 file (1 quick fix); ' +
        'Design system 1 violation at 1 location in 1 file; ' +
        'Events 1 violation at 1 location in 1 file; Shared kernel 1 violation at 1 location in 1 file',
    )
  })

  it('counts several quick fixes in the plural', () => {
    const two = findingsReport([
      finding('L3', 'a.ts', 'a1', { quickFix: true }),
      finding('L3', 'b.ts', 'b1', { quickFix: true }),
    ])
    expect(two[0]).toBe('To remove: 2 violations at 2 locations in 2 files (2 quick fixes)')
  })

  it('says so when nothing is to remove', () => {
    expect(findingsReport([])).toEqual(['To remove: none'])
  })
})
