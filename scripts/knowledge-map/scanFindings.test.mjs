import { describe, expect, it } from 'vitest'

import { inputs } from './fixture.mjs'
import { scanGraph } from './scan.mjs'

describe('scanGraph: the to-remove layer (#1696)', () => {
  const { graph, errors } = scanGraph(inputs())

  it('lists the findings: a Payload operation in a cms/ hook (L8) on another area’s content type (D3)', () => {
    expect(errors).toEqual([])
    expect(graph.findings.map((f) => [f.rule, f.mark, f.file, f.target])).toEqual([
      ['L8', 'N', 'src/modules/agents/cms/mcp.ts', 'payload.find'],
      ['D3', 'N', 'src/modules/agents/cms/mcp.ts', 'collection:events'],
    ])
  })

  it('gives every line a status, and marks the read line the D3 finding stands for', () => {
    expect(graph.edges.every((e) => ['allowed', 'to-remove'].includes(e.status))).toBe(true)
    expect(graph.edges.filter((e) => e.status === 'to-remove')).toEqual([
      expect.objectContaining({
        from: 'mcp-tool:findEvents',
        to: 'collection:events',
        type: 'reads',
        rules: ['D3'],
        files: ['src/modules/agents/cms/mcp.ts'],
      }),
    ])
  })
})
