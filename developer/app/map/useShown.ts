import { useMemo } from 'react'

import { partDetails } from './details'
import { areaDetails, domainDetails, rootDetails } from './detailsHubs'
import { FOUNDATION_ID, FOUNDATION_LABEL, foundationOf } from './foundation'
import type { MapState } from './useMapState'
import { ROOT_ID } from './view'

/** What the details show: the selected part, else the picked line, folded group, foundation, root, domain or area. */
export function useShown(m: MapState) {
  const { model, clusters, tree, selected, picked } = m
  return useMemo(() => {
    if (selected >= 0)
      return { kind: 'part' as const, d: partDetails(model, clusters, tree, selected) }
    // a picked line of the two architecture layers
    if (picked?.startsWith('l:'))
      return {
        kind: 'line' as const,
        key: picked.slice(2),
        d: {
          title: picked.includes('|to-remove') ? 'Line to remove' : 'Line to build',
          chips: [picked.includes('|to-remove') ? 'Violates a rule' : 'Planned'],
          summary: '',
        },
      }
    // a folded group: what it holds, listed in full
    if (picked?.startsWith('f:')) {
      const fold = m.shown.nodes.find((n) => n.id === picked)
      if (fold?.members) {
        const area = clusters.byKey.get(fold.cluster)?.label ?? ''
        return {
          kind: 'fold' as const,
          members: fold.members,
          covers: fold.covers ?? fold.members,
          d: {
            title: area ? `${area}: ${fold.label}` : fold.label,
            chips: ['folded group'],
            summary: `${fold.members.length} parts, folded into one node so the map stays readable. Each one is listed below.`,
          },
        }
      }
    }
    if (picked === FOUNDATION_ID)
      return {
        kind: 'foundation' as const,
        d: {
          title: FOUNDATION_LABEL,
          chips: ['library category'],
          summary: `The libraries used by more than half of the ${foundationOf(model).areaCount} areas that use any library. They are one node, and their lines are left off the map so it stays readable, but for those that violate a rule, which To remove draws; each one and who uses it are listed below. Payload is never here: the architecture keeps it at the edges, and its lines are what the refactoring removes.`,
        },
      }
    if (picked === ROOT_ID) return { kind: 'hub' as const, d: rootDetails(model, clusters, tree) }
    if (picked?.startsWith('m:'))
      return { kind: 'hub' as const, d: domainDetails(model, clusters, tree, picked.slice(2)) }
    if (picked?.startsWith('c:'))
      return { kind: 'hub' as const, d: areaDetails(model, clusters, tree, picked.slice(2)) }
    return null
  }, [model, clusters, tree, selected, picked, m.shown])
}
