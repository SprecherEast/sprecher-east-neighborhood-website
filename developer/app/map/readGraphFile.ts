import fs from 'node:fs'
import path from 'node:path'

import { plainGraph } from './plain'
import type { MapGraph } from './types'

/** Where the scanner writes the graph (`npm run knowledge:map`); never committed, so every build makes it first. */
/** The version of the scanner's graph the map reads (scripts/knowledge-map/graph.mjs): 2, with the eight group nodes. */
export const GRAPH_VERSION = 2
export const GRAPH_PATH = 'docs/knowledge/graph.json'
const REQUIRED = [
  'repository',
  'layers',
  'nodeTypes',
  'edgeTypes',
  'nodes',
  'edges',
  'gaps',
] as const

/** Reads and checks the scanner's graph from the repository at `root`. Throws a sentence a person can act on. */
export function readGraphFile(root: string): MapGraph {
  const file = path.join(root, GRAPH_PATH)
  if (!fs.existsSync(file)) {
    throw new Error(
      `The system map needs ${GRAPH_PATH}, which is not there. Run \`npm run knowledge:map\` first (\`npm run developer:build\` does it for you).`,
    )
  }
  let data: Record<string, unknown>
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    throw new Error(
      `${GRAPH_PATH} is not valid JSON. Run \`npm run knowledge:map\` to write it again.`,
    )
  }
  for (const key of REQUIRED) {
    if (!(key in data))
      throw new Error(
        `${GRAPH_PATH} has no \`${key}\`: it is not the scanner's graph. Run \`npm run knowledge:map\`.`,
      )
  }
  if (data.version !== GRAPH_VERSION) {
    throw new Error(
      `${GRAPH_PATH} is version ${String(data.version)}; the map reads version ${GRAPH_VERSION}. Run \`npm run knowledge:map\` to write it again.`,
    )
  }
  return plainGraph(data as unknown as MapGraph)
}
