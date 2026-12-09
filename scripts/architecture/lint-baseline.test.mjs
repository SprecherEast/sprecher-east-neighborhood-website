import fs from 'node:fs'

import { describe, expect, it } from 'vitest'

import { BASELINE_FILE, baselineGrowth, main, portedEntries } from './lint-baseline.mjs'

const entry = (count) => ({ 'boundaries/dependencies': { count } })

describe('the boundary lint baseline only shrinks', () => {
  it('reports a new file and a higher count', () => {
    const earlier = { 'src/a.ts': entry(2) }
    const now = { 'src/a.ts': entry(3), 'src/b.ts': entry(1) }
    expect(baselineGrowth(now, earlier)).toEqual([
      { file: 'src/a.ts', rule: 'boundaries/dependencies', before: 2, after: 3 },
      { file: 'src/b.ts', rule: 'boundaries/dependencies', before: 0, after: 1 },
    ])
  })

  it('lets it shrink or stay the same', () => {
    const earlier = { 'src/a.ts': entry(2), 'src/b.ts': entry(1) }
    expect(baselineGrowth({ 'src/a.ts': entry(1) }, earlier)).toEqual([])
    expect(baselineGrowth(earlier, earlier)).toEqual([])
  })

  it('refuses an entry in an area on its port', () => {
    const baseline = {
      'src/modules/events/application/x.ts': entry(1),
      'src/modules/news/x.ts': entry(1),
    }
    expect(portedEntries(baseline, ['events'])).toEqual(['src/modules/events/application/x.ts'])
  })

  it('holds for the committed baseline: no area on its port is listed', () => {
    const baseline = JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8'))
    expect(portedEntries(baseline)).toEqual([])
    expect(Object.keys(baseline).length).toBeGreaterThan(0)
  })

  it('passes on the repository as it stands, and needs a ref that resolves', () => {
    const lines = []
    expect(main({ argv: [], root: process.cwd(), out: (l) => lines.push(l) })).toBe(0)
    expect(lines[0]).toMatch(/^Boundary lint baseline: \d+ known breaks in \d+ files, none new$/)
    expect(main({ argv: ['--against', 'no-such-ref'], root: process.cwd(), out: () => {} })).toBe(1)
  })
})
