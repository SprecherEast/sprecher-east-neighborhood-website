import { describe, expect, it } from 'vitest'

import { targetReport } from './targetReport.mjs'

const target = (id, name, area, group, findings, exists = false) => ({
  id,
  name,
  area,
  group,
  findings,
  exists,
})
const edge = (to, type, status) => ({ from: 'layer:x', to, type, status })

describe('targetReport (#1707)', () => {
  const graph = {
    targets: [
      target('port:storage:events', 'Storage port', 'events', 'business', 7),
      target('port:suggestion-intake:events', 'Suggestion intake', 'events', 'business', 9),
      target('port:email-sender', 'Email sender', null, 'kernel', 6),
      target('port:human-verifier', 'HumanVerifier', null, 'kernel', 0, true),
    ],
    findings: [
      { resolvedBy: ['port:storage:events'] },
      { resolvedBy: ['port:email-sender', 'port:storage:events'] },
      { resolvedBy: [] },
    ],
    edges: [
      edge('port:storage:events', 'uses', 'to-build'),
      edge('port:storage:events', 'contains', 'allowed'),
      edge('port:human-verifier', 'implements', 'allowed'),
      edge('collection:posts', 'reads', 'allowed'),
    ],
  }

  it('gives the ports, their lines, and how many findings a port replaces against the rest', () => {
    expect(targetReport(graph)[0]).toBe(
      'To build: 4 ports (1 exists), 1 line to build and 1 real; ports replace 2 of 3 to-remove violations, the other 1 changes code without a port (its rule’s replacement)',
    )
  })

  it('lists each area’s ports with the violations each replaces, largest area first', () => {
    expect(targetReport(graph)[1]).toBe(
      '  By area: Events: Suggestion intake 9, Storage port 7; Shared kernel: Email sender 6, HumanVerifier 0',
    )
  })

  it('says so when there is nothing to build', () => {
    expect(targetReport({ targets: [], findings: [], edges: [] })).toEqual(['To build: none'])
  })
})
