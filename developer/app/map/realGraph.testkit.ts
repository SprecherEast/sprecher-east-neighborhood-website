import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, it } from 'vitest'

import type { MapGraph } from './types'

/**
 * A suite on the scanner's real graph (`docs/knowledge/graph.json`, git-ignored build output of `npm run
 * knowledge:map`). Where the graph is not built, as in CI's unit tests, the suite is skipped without running its
 * body: `describe.skipIf` still runs the body to collect the tests, which would read a graph that is not there.
 */
export function describeOnRealGraph(name: string, suite: (graph: MapGraph) => void) {
  const file = join(process.cwd(), 'docs/knowledge/graph.json')
  if (!existsSync(file)) {
    describe.skip(name, () => it('needs the graph: run `npm run knowledge:map`', () => {}))
    return
  }
  const graph = JSON.parse(readFileSync(file, 'utf8')) as MapGraph
  describe(name, () => suite(graph))
}
