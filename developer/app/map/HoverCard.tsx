import { cn } from '@/platform/lib/cn'
import { GLASS_SURFACE as GLASS } from '@/platform/ui/glassSurface'
import { Text } from '@/platform/ui/Text'

import { cardPlacement, domainOf, hoverHints, hoverKind, hoverSummary } from './hoverHints'
import type { MapModel } from './model'
import type { ViewNode } from './view'

/**
 * The small card beside the pointer over a node: what it is and where, its name, a short summary and how it connects
 * (a group says what it holds and how to open it), to the agreed spec. It fades in over 0.15 s with a 4 px rise.
 */
export function HoverCard({
  model,
  node,
  nodes,
  x,
  y,
}: {
  model: MapModel
  node: ViewNode
  /** The nodes drawn: the card names the domain the node belongs to */
  nodes: readonly ViewNode[]
  x: number
  y: number
}) {
  const summary = node.part >= 0 ? hoverSummary(model.nodes[node.part].summary) : ''
  return (
    <div
      role="presentation"
      style={cardPlacement({ x, y }, { width: window.innerWidth, height: window.innerHeight })}
      className={cn(
        'pointer-events-none fixed z-40 w-max rounded-xl px-3.5 py-2.5 motion-safe:animate-[map-tooltip-in_150ms_ease-out]',
        GLASS,
      )}
    >
      <Text variant="label" className="text-[11px] tracking-[0.7px]">
        {hoverKind(node, domainOf(nodes, node))}
      </Text>
      <p className="text-[13px] font-bold break-words">{node.label}</p>
      {summary ? <p className="mt-1 text-xs text-muted-foreground">{summary}</p> : null}
      <p className="mt-2 text-[11px] text-muted-foreground tabular-nums">
        {hoverHints(model, node).join(' · ')}
      </p>
    </div>
  )
}
