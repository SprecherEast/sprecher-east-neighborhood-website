/** The nodes the drill-down draws: their sizes, and how one is made (`buildView` in `view.ts`). */
import type { Clusters } from './clusters'
import type { Domain } from './domains'
import { kindOf, partLabel } from './kinds'
import type { MapModel } from './model'
import { partId, type Level, type ViewNode } from './view'

/** The size of each kind of node, from the agreed spec: the centre, a domain and an area a size each. */
export const ROOT_RADIUS = 30
export const MODULE_RADIUS = 22
export const CLUSTER_RADIUS = 13
/** A part grows a little with how many links it has: a screen or anything else, a note, a table or endpoint. */
export function partRadius(degree: number, kind = 'ui'): number {
  if (kind === 'doc') return 8
  if (kind === 'data' || kind === 'api') return 4.5 + Math.min(5, Math.sqrt(degree) * 0.9)
  return 6.5 + Math.min(6, Math.sqrt(degree) * 1.25)
}

/** One part of an area, drawn in its domain's colour, its kind giving its shape and its links its size. */
export function partNode(
  model: MapModel,
  clusters: Clusters,
  part: number,
  key: string,
  areaLabel: string,
  domain: Domain,
): ViewNode {
  const n = model.nodes[part]
  const kind = kindOf(n.type).key
  const p = node(
    partId(part),
    'part',
    part,
    key,
    domain.key,
    partLabel(n, areaLabel, domain.label),
    kind,
    domain.tone,
    1,
    false,
    partRadius(model.incident[part].length, kind),
  )
  p.type = n.type
  p.group = clusters.groupOf[part]
  if (p.group === n.id) p.hub = true
  if (n.watchOuts.length > 0) p.warns = true
  return p
}

export function node(
  id: string,
  level: Level,
  part: number,
  cluster: string,
  module: string,
  label: string,
  kind: string,
  tone: number,
  size: number,
  collapsed: boolean,
  radius: number,
): ViewNode {
  return {
    id,
    level,
    part,
    cluster,
    module,
    group: cluster || module || id,
    label,
    kind,
    tone,
    size,
    collapsed,
    radius,
  }
}
