import { cn } from '@/platform/lib/cn'
import { GLASS_SURFACE as GLASS } from '@/platform/ui/glassSurface'

import { kindByKey } from './kinds'
import { hoverHints } from './hoverHints'
import type { MapModel } from './model'
import type { ViewNode } from './view'

/** The small card beside the pointer over a node: what it is, and how it connects (a cluster says what it holds). */
export function HoverCard({
  model,
  node,
  x,
  y,
}: {
  model: MapModel
  node: ViewNode
  x: number
  y: number
}) {
  const hints = hoverHints(model, node)
  const summary = node.part >= 0 ? model.nodes[node.part].summary : ''
  return (
    <div
      role="presentation"
      style={{ left: Math.min(x + 14, window.innerWidth - 272), top: y + 14 }}
      className={cn(
        'pointer-events-none fixed z-40 w-64 rounded-xl px-3.5 py-2.5 motion-safe:animate-[map-tooltip-in_150ms_ease-out]',
        GLASS,
      )}
    >
      <p className="text-xs text-muted-foreground">
        {node.part < 0 ? 'Area' : kindByKey(node.kind).label}
      </p>
      <p className="text-sm font-semibold break-words">{node.label}</p>
      {summary ? (
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{summary}</p>
      ) : null}
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums">
        {hints.map((hint) => (
          <li key={hint}>{hint}</li>
        ))}
      </ul>
    </div>
  )
}
