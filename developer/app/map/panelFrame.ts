/** Where a floating panel sits, in pixels from the top left of the map, and how wide it is. */
export type PanelFrame = { x: number; y: number; width: number }

export const MIN_PANEL_WIDTH = 240
export const MAX_PANEL_WIDTH = 640
const KEEP_VISIBLE = 64

/**
 * A frame moved to (`x`, `y`) and sized to `width`, kept inside the map: the width within its limits (and the
 * map's), and enough of the panel left on screen to grab it again.
 */
export function clampFrame(
  frame: PanelFrame,
  container: { width: number; height: number },
): PanelFrame {
  const width = Math.round(
    Math.min(Math.max(frame.width, MIN_PANEL_WIDTH), Math.min(MAX_PANEL_WIDTH, container.width)),
  )
  const x = Math.round(
    Math.min(Math.max(frame.x, KEEP_VISIBLE - width), container.width - KEEP_VISIBLE),
  )
  const y = Math.round(Math.min(Math.max(frame.y, 0), container.height - KEEP_VISIBLE))
  return { x, y, width }
}
