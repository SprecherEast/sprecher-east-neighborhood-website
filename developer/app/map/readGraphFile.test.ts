import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH } from './fixture'
import { GRAPH_PATH, readGraphFile } from './readGraphFile'

const dirs: string[] = []
function repoWith(content?: string) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'map-'))
  dirs.push(root)
  if (content !== undefined) {
    fs.mkdirSync(path.join(root, path.dirname(GRAPH_PATH)), { recursive: true })
    fs.writeFileSync(path.join(root, GRAPH_PATH), content)
  }
  return root
}
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })))

describe('readGraphFile', () => {
  it('reads the graph the scanner wrote', () => {
    const graph = readGraphFile(repoWith(JSON.stringify(FIXTURE_GRAPH)))
    expect(graph.nodes).toHaveLength(FIXTURE_GRAPH.nodes.length)
  })

  it('reads version 2 as it is, with its group nodes and each node’s group', () => {
    const graph = readGraphFile(repoWith(JSON.stringify(FIXTURE_GRAPH)))
    expect(graph.version).toBe(2)
    expect(graph.nodes.filter((n) => n.type === 'architecture-group')).toHaveLength(3)
    expect(graph.nodes.find((n) => n.id === 'module:events')?.group).toBe('business')
  })

  it('refuses version 1, which has no group nodes, and says to scan again', () => {
    expect(() => readGraphFile(repoWith(JSON.stringify({ ...FIXTURE_GRAPH, version: 1 })))).toThrow(
      /version 1; the map reads version 2.*knowledge:map/,
    )
  })

  it('says to run the scanner when the file is not there', () => {
    expect(() => readGraphFile(repoWith())).toThrow(/npm run knowledge:map/)
  })

  it('refuses a file that is not a graph, naming what is missing', () => {
    expect(() => readGraphFile(repoWith('{"nodes": []}'))).toThrow(/has no `repository`/)
    expect(() => readGraphFile(repoWith('not json'))).toThrow(/not valid JSON/)
  })

  it('refuses a graph of a version it does not know', () => {
    expect(() =>
      readGraphFile(repoWith(JSON.stringify({ ...FIXTURE_GRAPH, version: 99 }))),
    ).toThrow(/version 99/)
  })
})
