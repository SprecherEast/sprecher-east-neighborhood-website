import { describe, expect, it } from 'vitest'

import { areaDataLinksFile } from '../architecture/model.mjs'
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
    expect(graph.edges.every((e) => ['allowed', 'to-remove', 'to-build'].includes(e.status))).toBe(
      true,
    )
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

describe('scanGraph: the to-build layer (#1707)', () => {
  const { graph, errors } = scanGraph(inputs())
  const line = (from, to, type) =>
    graph.edges.find((e) => e.from === from && e.to === to && e.type === type)

  it('names the port that replaces each finding, and lists the ports drawn', () => {
    expect(errors).toEqual([])
    expect(graph.findings.map((f) => [f.rule, f.resolvedBy])).toEqual([
      ['L8', []],
      ['D3', ['port:suggestion-intake:events']],
    ])
    expect(graph.targets.find((t) => t.id === 'port:suggestion-intake:events')).toMatchObject({
      findings: 1,
      rules: { D3: 1 },
    })
  })

  it('draws a port in code that data/ imports as a real line, and its missing use as to build', () => {
    expect(graph.nodes.find((n) => n.id === 'port:storage:events')).toMatchObject({
      type: 'port',
      path: 'src/modules/events/domain/ports.ts',
      group: 'business',
    })
    expect(line('layer:events/data', 'port:storage:events', 'implements').status).toBe('allowed')
    expect(line('module:events', 'port:storage:events', 'uses').status).toBe('to-build')
    expect(line('layer:agents/cms', 'port:suggestion-intake:events', 'uses').status).toBe(
      'to-build',
    )
  })
})

describe('scanGraph: a declared data link in the wrong owner’s list (#1879)', () => {
  it('fails the scan, naming the list the row sits in', () => {
    const list = areaDataLinksFile('events')
    const base = inputs()
    // `media` is no area's, so Events' row for it can allow nothing
    const text = "export const DATA_LINKS = [{ from: 'events', field: 'image', to: 'media' }]"
    const { errors } = scanGraph({
      ...base,
      files: [...base.files, list].sort(),
      read: (file) => (file === list ? text : base.read(file)),
    })
    expect(errors.map((e) => [e.rule, e.node])).toEqual([['DATA-LINK-NOT-OWNED', list]])
  })
})
