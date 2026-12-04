/** The longest between two clicks that make a double-click, in ms. */
export const DOUBLE_CLICK_MS = 350

/**
 * Tells a double-click from two single clicks: the graph library reports clicks only, so a second click on the same
 * node (or both on empty space, `null`) soon after the first is the double. A third click starts the next pair.
 */
export class ClickTracker {
  private lastId: string | null | undefined = undefined
  private lastAt = -Infinity

  click(id: string | null, now: number): boolean {
    const double = this.lastId === id && now - this.lastAt <= DOUBLE_CLICK_MS
    this.lastId = double ? undefined : id
    this.lastAt = double ? -Infinity : now
    return double
  }
}
