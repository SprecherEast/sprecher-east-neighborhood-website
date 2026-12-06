import type { Metadata } from 'next'

import { RULES } from '../../../scripts/architecture/rules.mjs'

import './map.css'
import { readGraphFile } from './readGraphFile'
import { SystemMap } from './SystemMap.client'

export const metadata: Metadata = { title: 'System map' }

/** The command that builds the developer pages, and so this page, from the notes and the code. */
const REBUILD_COMMAND = 'npm run developer:build'

/**
 * The system map (#1463): how the application and the way the team works fit together, drawn from the
 * scanner's graph (`npm run knowledge:map`, which the build runs first). The graph is read once, here,
 * when the page is exported, so the published page makes no request of its own.
 */
export default function SystemMapPage() {
  const read = readGraphFile(process.cwd())
  // MOCKUP (#1708): each rule's title, for the findings list
  const graph = {
    ...read,
    ruleTitles: Object.fromEntries(
      RULES.map((r: { id: string; title: string }) => [r.id, r.title]),
    ),
  }
  return (
    <>
      <h1 className="sr-only">System map</h1>
      <SystemMap
        graph={graph}
        builtAt={new Date().toISOString().slice(0, 10)}
        rebuildCommand={REBUILD_COMMAND}
      />
    </>
  )
}
