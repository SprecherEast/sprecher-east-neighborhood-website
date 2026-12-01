import type { MapModel } from './model'

/** Whether a kind of part the layer switches reveal is drawn: not at all, all of them, or only the busy ones. */
export type Show = 'off' | 'all' | 'busy'

/** The two kinds of part a switch reveals: the API endpoints and the database tables. */
export type Reveal = { endpoints: Show; tables: Show }

export const REVEAL_NONE: Reveal = { endpoints: 'off', tables: 'off' }

/** A table or an endpoint is busy ("high traffic") when this many relationships or more touch it. */
export const BUSY_LINKS = 5

/** What a part is to the switches: an endpoint, a table (a collection or a global), or anything else. */
export function revealKind(type: string): keyof Reveal | null {
  if (type === 'endpoint') return 'endpoints'
  if (type === 'collection' || type === 'global') return 'tables'
  return null
}

/** Whether `part` may be drawn with the switches as they are: any other part always may. */
export function revealable(model: MapModel, part: number, reveal: Reveal): boolean {
  const kind = revealKind(model.nodes[part].type)
  if (!kind) return true
  const show = reveal[kind]
  return show === 'all' || (show === 'busy' && model.incident[part].length >= BUSY_LINKS)
}

/**
 * The endpoints and tables to draw around the selected part even though their areas are closed: its direct
 * neighbours of a kind whose switch is on, so they fan out around it.
 */
export function aroundSelection(model: MapModel, part: number, reveal: Reveal): Set<number> {
  const out = new Set<number>()
  if (part < 0) return out
  for (const i of model.incident[part]) {
    const edge = model.edges[i]
    const other = edge.from === part ? edge.to : edge.from
    if (revealKind(model.nodes[other].type) && revealable(model, other, reveal)) out.add(other)
  }
  return out
}

/**
 * The parts drawn whatever their area and switches: the selected part, the tables and endpoints around it that the
 * switches reveal, and every stop of a traced route while it stands.
 */
export function forcedParts(
  model: MapModel,
  selected: number,
  reveal: Reveal,
  route: { nodes: readonly number[] } | null,
): Set<number> {
  const out = aroundSelection(model, selected, reveal)
  if (selected >= 0) out.add(selected)
  for (const stop of route?.nodes ?? []) out.add(stop)
  return out
}
