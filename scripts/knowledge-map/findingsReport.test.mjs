import { describe, expect, it } from 'vitest'

import { findingsReport } from './findingsReport.mjs'

const finding = (rule, file, group = 'business', area = 'news') => ({
  rule,
  mark: 'N',
  file,
  group,
  area,
})

describe('findingsReport', () => {
  it('counts findings and files per rule in the record order, then per area by size', () => {
    const lines = findingsReport([
      finding('L4', 'a.ts'),
      finding('L4', 'a.ts'),
      finding('G9', 'b.ts', 'kernel', 'lib'),
      finding('L4', 'c.ts', 'business', 'events'),
    ])
    expect(lines[0]).toBe('To remove: 4 findings in 3 files')
    expect(lines[1]).toMatch(/^ {2}G9 \(N\) 1 finding in 1 file: Generated Payload types/)
    expect(lines[2]).toMatch(/^ {2}L4 \(N\) 3 findings in 2 files: use-cases/)
    expect(lines[3]).toBe(
      '  By area: News 2 in 1 file; Events 1 in 1 file; Shared kernel 1 in 1 file',
    )
  })

  it('says so when nothing is to remove', () => {
    expect(findingsReport([])).toEqual(['To remove: none'])
  })
})
