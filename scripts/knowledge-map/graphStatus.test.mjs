import fs from 'node:fs'
import { describe, expect, it } from 'vitest'

import { assemble, makeEdge, makeNode, nodeId } from './graph.mjs'
import { vocabulary } from './vocabulary.mjs'

const vocab = vocabulary(JSON.parse(fs.readFileSync('docs/knowledge/note-schema.json', 'utf8')))
const site = makeNode({ id: 'site:s', type: 'site', name: 'S', path: 'a.ts' })
const layer = (key) =>
  makeNode({ id: nodeId('layer', key), type: 'layer', name: key, path: 'a.ts', group: 'business' })
const nodes = [site, layer('news/application'), layer('news/data')]
const contains = nodes.slice(1).map((n) => makeEdge({ from: 'site:s', to: n.id, type: 'contains' }))

const lineOf = (...edges) => {
  const { graph, errors } = assemble([{ nodes, edges: [...contains, ...edges] }], {
    exists: () => true,
    vocab,
  })
  expect(errors).toEqual([])
  return graph.edges.find((e) => e.type === 'uses')
}
const uses = (extra) =>
  makeEdge({ from: 'layer:news/application', to: 'layer:news/data', type: 'uses', ...extra })

describe('the status of a line (decision 0026 section 4, #1696)', () => {
  it('builds an edge with no rules unless some are given', () => {
    expect(uses()).not.toHaveProperty('rules')
    expect(uses({ rules: ['L4'], files: ['a.ts'] })).toMatchObject({
      rules: ['L4'],
      files: ['a.ts'],
    })
  })

  it('calls a line that breaks no rule allowed, with no rules or files', () => {
    const line = lineOf(uses())
    expect(line.status).toBe('allowed')
    expect(line).not.toHaveProperty('rules')
    expect(line).not.toHaveProperty('files')
  })

  it('calls a line to remove when any import merged into it breaks a rule, with every rule and file once, sorted', () => {
    const line = lineOf(
      uses({ rules: ['L4'], files: ['b.ts'] }),
      uses(),
      uses({ rules: ['L3', 'L4'], files: ['a.ts', 'b.ts'] }),
    )
    expect(line).toMatchObject({
      status: 'to-remove',
      rules: ['L3', 'L4'],
      files: ['a.ts', 'b.ts'],
      count: 3,
    })
  })

  it('calls a planned line to build (#1707), and keeps it to build only while every line merged into it is planned', () => {
    expect(lineOf(uses({ planned: true }))).toMatchObject({ status: 'to-build' })
    expect(lineOf(uses({ planned: true }))).not.toHaveProperty('planned')
    expect(lineOf(uses({ planned: true }), uses()).status).toBe('allowed')
  })

  it('gives every line of the graph a status', () => {
    const { graph } = assemble([{ nodes, edges: contains }], { exists: () => true, vocab })
    expect(graph.edges.every((e) => e.status === 'allowed')).toBe(true)
  })
})
