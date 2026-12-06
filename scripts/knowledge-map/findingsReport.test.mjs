import { describe, expect, it } from 'vitest'

import { findingsReport } from './findingsReport.mjs'

const finding = (rule, file, place, extra = {}) => ({
  rule,
  mark: 'N',
  file,
  place,
  target: 'x',
  generated: false,
  group: 'business',
  area: 'news',
  ...extra,
})

describe('findingsReport', () => {
  const lines = findingsReport([
    finding('L4', 'a.ts', 'a1'),
    finding('L3', 'a.ts', 'a1'),
    finding('L3', 'a.ts', 'a2', { target: 'server-only' }),
    finding('G9', 'b.ts', 'b1', { group: 'kernel', area: 'lib' }),
    finding('L4', 'c.ts', 'c1', { area: 'events' }),
    finding('G7', 'r.ts', 'r1', { group: 'design', area: 'ui', generated: true }),
  ])

  it('gives rule breaks and distinct places side by side, and names the generated and guard parts', () => {
    expect(lines[0]).toBe(
      'To remove: 6 breaks at 5 places in 4 files (1 in generated files; 1 on the build guard `server-only`)',
    )
  })

  it('has one line per rule in the record order', () => {
    expect(lines.slice(1, 5).map((line) => line.split(':')[0])).toEqual([
      '  G7 (N) 1 break at 1 place in 1 file (1 in generated files)',
      '  G9 (N) 1 break at 1 place in 1 file',
      '  L3 (N) 2 breaks at 2 places in 1 file (1 on the build guard `server-only`)',
      '  L4 (N) 2 breaks at 2 places in 2 files',
    ])
  })

  it('counts per area, largest first, with the parts named apart', () => {
    expect(lines[5]).toBe(
      '  By area: News 3 breaks at 2 places in 1 file (1 on the build guard `server-only`); ' +
        'Design system 1 break at 1 place in 1 file (1 in generated files); ' +
        'Events 1 break at 1 place in 1 file; Shared kernel 1 break at 1 place in 1 file',
    )
  })

  it('says so when nothing is to remove', () => {
    expect(findingsReport([])).toEqual(['To remove: none'])
  })
})
