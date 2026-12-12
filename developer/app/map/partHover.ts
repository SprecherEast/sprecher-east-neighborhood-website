import type React from 'react'

/** Lights a part on the map while the pointer is over its name in a panel (`null` clears it). */
export type HoverPart = (part: number | null) => void

type PointerHandlers = {
  onPointerEnter: (event: React.PointerEvent) => void
  onPointerLeave: (event: React.PointerEvent) => void
}

/**
 * The pointer handlers that make a name in a panel light its part on the map, exactly as hovering the part there
 * would. Only a mouse hovers: a touch or a pen tap is a click, as on the map itself (`hoverGate.ts`). Nothing when
 * the list was given no `onHover`.
 */
export function partHover(onHover: HoverPart | undefined, part: number): Partial<PointerHandlers> {
  if (!onHover) return {}
  return {
    onPointerEnter: (event) => {
      if (event.pointerType === 'mouse') onHover(part)
    },
    onPointerLeave: (event) => {
      if (event.pointerType === 'mouse') onHover(null)
    },
  }
}
