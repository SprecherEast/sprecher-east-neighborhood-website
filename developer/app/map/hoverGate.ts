/** How far, in CSS pixels, the pointer must move after a click before hovering lights parts again. */
export const HOVER_SLOP = 6

/**
 * Decides whether a hover may light the map. Only a mouse hovers: a touch or a pen tap is a click, never a hover.
 * After a click the hover waits until the pointer really moves, so the part that slides under a still cursor (or
 * finger) when an area opens is not taken for a hover.
 */
export class HoverGate {
  private kind = ''
  private at = { x: 0, y: 0 }
  private heldAt: { x: number; y: number } | null = null

  /** Any pointer event over the map: remembers what kind of pointer it is and where it is. */
  pointer(kind: string, x: number, y: number) {
    this.kind = kind
    this.at = { x, y }
    if (this.heldAt && Math.hypot(x - this.heldAt.x, y - this.heldAt.y) > HOVER_SLOP)
      this.heldAt = null
  }

  /** A click or tap: hovering waits for the pointer to move away from here. */
  clicked() {
    this.heldAt = { ...this.at }
  }

  /** Whether a hover reported now should light the map. */
  allows(): boolean {
    return this.kind === 'mouse' && this.heldAt === null
  }

  /** Where the pointer is, for the hover card. */
  where() {
    return this.at
  }
}
