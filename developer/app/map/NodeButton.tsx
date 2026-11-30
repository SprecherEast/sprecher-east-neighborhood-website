import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'

import { kindOf } from './kinds'
import type { MapModel } from './model'
import { KindSwatch } from './Swatches'
import { COARSE_TARGET } from './touch'

/** A row that selects a node: its kind's colour, its name, and a short note at the end (its type unless told otherwise). */
export function NodeButton({
  model,
  node,
  onSelect,
  note,
}: {
  model: MapModel
  node: number
  onSelect: (n: number) => void
  note?: string
}) {
  const { type, name } = model.nodes[node]
  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn('min-h-9 w-full justify-start gap-2.5 text-left font-normal', COARSE_TARGET)}
      onClick={() => onSelect(node)}
    >
      <KindSwatch token={kindOf(type).token} />
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <span className="shrink-0 text-xs text-muted-foreground">
        {note ?? type.replace(/-/g, ' ')}
      </span>
    </Button>
  )
}
