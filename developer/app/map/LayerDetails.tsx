import React from 'react'

import { Text } from '@/platform/ui/Text'

import { lineFindings } from './layers'
import { OverallSection, ToBuildSection, ToRemoveSection } from './LayerSections'
import type { MapState } from './useMapState'
import { endId, ROOT_ID } from './view'

/**
 * MOCKUP (#1708): the To remove and To build sections for what the details show: the root (the whole refactoring
 * first), a group, an area (picked, or its own part reached through the search), a part (the breaks in its file or
 * folder), or a picked line (its rules and files).
 */
export function LayerDetails({
  m,
  id,
  onSelect,
}: {
  m: MapState
  id: string
  onSelect: (part: number) => void
}) {
  const { model, layerIndex, layersOn } = m
  const remove = layersOn.has('to-remove')
  const build = layersOn.has('to-build')
  if (!remove && !build) return null
  const key = id === ROOT_ID ? 'root' : id
  const all = model.graph.findings ?? []
  const findings = layerIndex.findingsFor(key)
  const ports = layerIndex.portsFor(key)
  const titles = model.graph.ruleTitles ?? {}
  return (
    <>
      {key === 'root' ? <OverallSection findings={all} ports={model.graph.targets ?? []} /> : null}
      {remove ? (
        <ToRemoveSection
          findings={findings}
          ruleTitles={titles}
          rulesWithLines={layerIndex.rulesWithLines}
        />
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

/** A planned line's kind, as a reader says it. */
const PLANNED: Record<string, string> = {
  implements: 'a planned port implementation',
  uses: 'a planned use of a port',
  binds: 'a planned binding of a port',
}

/** The details of a picked line: where it runs from and to, and the breaks it stands for or the port it plans. */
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
