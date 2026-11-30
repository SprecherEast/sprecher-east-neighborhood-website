import { Button } from '@/platform/ui/Button'

import type { MapModel } from './model'

/** A row that selects a node: its name, and a short note (its type unless told otherwise). */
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
  return (
    <Button
      variant="ghost"
      size="sm"
      className="w-full justify-start text-left font-normal"
      onClick={() => onSelect(node)}
    >
      <span className="min-w-0 flex-1 truncate">{model.nodes[node].name}</span>
      <span className="shrink-0 text-xs text-muted-foreground">
        {note ?? model.nodes[node].type}
      </span>
    </Button>
  )
}
