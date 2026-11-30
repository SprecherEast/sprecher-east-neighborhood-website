import { Button } from '@/platform/ui/Button'

import type { MapModel } from './model'
import type { Styles } from './style'
import { ShapeSwatch } from './Swatches'

/** A row that selects a node: its shape and colour, its name, and a short note at the end (its type unless told otherwise). */
export function NodeButton({
  model,
  styles,
  node,
  onSelect,
  note,
}: {
  model: MapModel
  styles: Styles
  node: number
  onSelect: (n: number) => void
  note?: string
}) {
  const { type, name } = model.nodes[node]
  return (
    <Button
      variant="ghost"
      size="sm"
      className="w-full justify-start gap-2.5 text-left font-normal"
      onClick={() => onSelect(node)}
    >
      <ShapeSwatch
        shape={styles.nodes[type].shape}
        token={styles.nodes[type].token}
        className="size-3"
      />
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <span className="shrink-0 text-xs text-muted-foreground">
        {note ?? type.replace(/-/g, ' ')}
      </span>
    </Button>
  )
}
