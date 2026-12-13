import React from 'react'

import { Text } from '@/platform/ui/Text'

import { counted } from './disclosure'
import { lineFindings } from './layers'
import { fileLinks } from './links'
import { ByAreaList, type AreaRow } from './ByAreaList'
import type { FindingLinks } from './FindingRows'
import { OverallSection, ToBuildSection, ToRemoveSection } from './LayerSections'
import type { MapFinding } from './types'
import type { MapState } from './useMapState'
import { endId, ROOT_ID } from './view'

/**
 * The To remove and To build sections for what the details show: the root (the whole refactoring
 * first), a group, an area (picked, or its own part reached through the search), a part (the violations in its file or
 * folder), or a picked line (its rules and files).
 */
export function LayerDetails({
  m,
  id,
  onSelect,
  onOpen,
  covers,
}: {
  m: MapState
  id: string
  /** The parts a folded node stands for: its sections count what is folded inside it too */
  covers?: readonly number[]
  onSelect: (part: number) => void
  /** Opens an area or a group from the "By area" list */
  onOpen: (id: string) => void
}) {
  const { model, layerIndex, layersOn } = m
  const remove = layersOn.has('to-remove')
  const build = layersOn.has('to-build')
  if (!remove && !build) return null
  const key = id === ROOT_ID ? 'root' : id
  const all = model.graph.findings ?? []
  const many = covers !== undefined && covers.length > 1
  const findings = many
    ? covers.flatMap((p) => layerIndex.findingsFor(`p${p}`))
    : layerIndex.findingsFor(key)
  const ports = many
    ? covers.flatMap((p) => layerIndex.portsFor(`p${p}`))
    : layerIndex.portsFor(key)
  const titles = model.graph.ruleTitles ?? {}
  return (
    <>
      {key === 'root' ? <OverallSection findings={all} ports={model.graph.targets ?? []} /> : null}
      {remove ? (
        <ToRemoveSection
          findings={findings}
          ruleTitles={titles}
          rulesWithLines={layerIndex.rulesWithLines}
          tiles={key !== 'root'}
          {...findingLinks(m)}
          byArea={
            key === 'root' || key.startsWith('m:') ? (
              <ByAreaList rows={areaRows(m, findings)} onOpen={onOpen} />
            ) : null
          }
        />
      ) : null}
      {remove && key.startsWith('c:') ? (
        <OutsideParts m={m} findings={findings} area={key} />
      ) : null}
      {build ? (
        <ToBuildSection
          ports={ports}
          scope={key === 'root' ? all : findings}
          all={all}
          partOf={(port) => model.index.get(port)}
          onSelect={onSelect}
        />
      ) : null}
    </>
  )
}

/**
 * The violations of an area that sit outside all its parts (a declared link in a generated page, a file in no folder
 * part), said in one row, so the parts' badges plus this add up to the area's count.
 */
function OutsideParts({
  m,
  findings,
  area,
}: {
  m: MapState
  findings: readonly MapFinding[]
  area: string
}) {
  const outside = findings.filter((f) => {
    const owner = m.layerIndex.owners.get(f)
    return owner === undefined || `c:${m.clusters.clusterOf[owner]}` !== area
  })
  if (outside.length === 0) return null
  const files = [...new Set(outside.map((f) => f.file))]
  return (
    <Text variant="small" className="-mt-2 text-muted-foreground">
      {counted(outside.length, 'violation')} outside its layers, in{' '}
      <code className="font-mono text-xs break-all text-foreground">{files.join(', ')}</code>
    </Text>
  )
}

/** What the findings list opens and names: each file on GitHub and in VS Code, each port by its name. */
function findingLinks(m: MapState): FindingLinks {
  const names = new Map((m.model.graph.targets ?? []).map((t) => [t.id, t.name]))
  return {
    links: fileLinks(m.model.graph.repository, m.editorFolder),
    portName: (id) => names.get(id) ?? id,
  }
}

/** A planned line's kind, as a reader says it. */
const PLANNED: Record<string, string> = {
  implements: 'a planned port implementation',
  uses: 'a planned use of a port',
  binds: 'a planned binding of a port',
}

/** The violations of a set by the area they are counted on (a group's own when outside its areas), largest first. */
function areaRows(m: MapState, findings: readonly MapFinding[]): AreaRow[] {
  const rows = new Map<string, MapFinding[]>()
  for (const f of findings) {
    const at = m.layerIndex.areaOf(f)
    rows.set(at, [...(rows.get(at) ?? []), f])
  }
  const name = (id: string) =>
    id.startsWith('c:')
      ? (m.clusters.byKey.get(id.slice(2))?.label ?? id)
      : `${m.tree.domains.find((d) => d.key === id.slice(2))?.label ?? id} (outside its areas)`
  return [...rows]
    .map(([id, own]) => ({
      id,
      name: name(id),
      violations: own.length,
      files: new Set(own.map((f) => f.file)).size,
    }))
    .sort((a, b) => b.violations - a.violations || a.name.localeCompare(b.name))
}

/** The details of a picked line: where it runs from and to, and the violations it stands for or the port it plans. */
export function LineDetails({ m, linkKey }: { m: MapState; linkKey: string }) {
  const link = m.shown.links.find((l) => l.key === linkKey)
  if (!link?.edges)
    return <p className="text-sm text-muted-foreground">This line is no longer drawn.</p>
  const name = (end: typeof link.source) =>
    m.shown.nodes.find((n) => n.id === endId(end))?.label ?? endId(end)
  const edges = link.edges.map((i) => m.model.edges[i])
  const removes = link.layer === 'to-remove'
  return (
    <>
      <p className="text-sm text-foreground">
        From <strong>{name(link.source)}</strong> to <strong>{name(link.target)}</strong>
        {removes
          ? ''
          : `: ${PLANNED[link.kind ?? 'uses'] ?? 'a planned connection'}, not in the code yet.`}
      </p>
      {removes ? (
        <ToRemoveSection
          findings={lineFindings(m.model, edges)}
          ruleTitles={m.model.graph.ruleTitles ?? {}}
          rulesWithLines={m.layerIndex.rulesWithLines}
          {...findingLinks(m)}
        />
      ) : (
        <section aria-label="Planned connections">
          <Text variant="label" as="h3" className="text-xs">
            Planned connections {edges.length}
          </Text>
          <ul className="mt-2 flex flex-col gap-1 text-sm text-foreground">
            {edges.map((e) => (
              <li key={`${e.from}|${e.to}|${e.type}`}>
                {m.model.nodes[e.from].name} {e.type} {m.model.nodes[e.to].name}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
