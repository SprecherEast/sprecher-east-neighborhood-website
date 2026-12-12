/**
 * The arithmetic of dragging a phone sheet by its tab (`SheetTab.client.tsx`), kept free of the DOM so it can be
 * tested alone. A sheet sits along the top or the bottom edge of the map; its tab faces the map, so pulling the tab
 * toward the map opens the sheet and pushing it back folds it.
 */

export type SheetEdge = 'top' | 'bottom'

/** A pointer that moves less than this between press and release tapped the tab: it toggles, like the chevron. */
export const TAP_SLOP_PX = 6

/** How far the tab must travel, toward or away from the map, for the sheet to settle in that direction on release. */
export const SETTLE_PX = 24

/** How far a vertical move goes toward the map: down for a top sheet, up for a bottom sheet. */
export function towardMap(edge: SheetEdge, dy: number): number {
  return edge === 'top' ? dy : -dy
}

/** Whether a drag that has moved `dy` so far is still a tap. */
export function isTap(dy: number): boolean {
  return Math.abs(dy) < TAP_SLOP_PX
}

/**
 * Where the sheet settles when the tab is let go, `dy` from where it was pressed. A press that never moved past the
 * tap slop (`moved` false) was a tap: it toggles the sheet. A drag opens it once it ends far enough toward the map and
 * folds it once it ends far enough back; otherwise, including a drag that came back to where it started, the sheet
 * returns to how it was.
 */
export function settle(
  edge: SheetEdge,
  startReduced: boolean,
  dy: number,
  moved: boolean,
): 'open' | 'reduced' {
  if (!moved) return startReduced ? 'open' : 'reduced'
  const travelled = towardMap(edge, dy)
  if (travelled >= SETTLE_PX) return 'open'
  if (travelled <= -SETTLE_PX) return 'reduced'
  return startReduced ? 'reduced' : 'open'
}

/** The sheet's height while it follows the tab: its height at the press, moved with the tab, never under `min`. */
export function dragHeight(edge: SheetEdge, startHeight: number, dy: number, min: number): number {
  return Math.max(min, startHeight + towardMap(edge, dy))
}
