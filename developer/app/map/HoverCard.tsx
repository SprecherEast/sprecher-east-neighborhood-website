import { cn } from '@/platform/lib/cn'
import { GLASS_SURFACE as GLASS } from '@/platform/ui/glassSurface'

import { kindByKey } from './kinds'
import { connections } from './links'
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
  const links = node.part >= 0 ? connections(model, node.part) : null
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
      <p className="mt-2 flex gap-3 text-xs tabular-nums">
        {links ? (
          <>
            <span>
              <span aria-hidden="true">→ </span>uses {links.uses.length}
            </span>
            <span>
              <span aria-hidden="true">← </span>used by {links.usedBy.length}
            </span>
          </>
        ) : (
          <span>{node.size} parts inside. Click to open.</span>
        )}
      </p>
    </div>
  )
}
