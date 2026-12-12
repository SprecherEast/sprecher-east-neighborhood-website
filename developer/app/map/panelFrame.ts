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

/** Space between a panel and the map's edge, in pixels */
export const PANEL_GAP = 16
/** The controls panel's width when it opens, and the details panel's */
export const CONTROLS_WIDTH = 330
export const DETAILS_WIDTH = 400
/** How far in from the left the controls reach, and from the right the details, with the gap beside each */
export const CONTROLS_REACH = PANEL_GAP * 2 + CONTROLS_WIDTH
export const DETAILS_REACH = PANEL_GAP * 2 + DETAILS_WIDTH

/** The narrowest stretch of map worth framing between the panels, in pixels */
export const MIN_FRAMED_WIDTH = 200

/**
 * The room the controls keep at the map's left: their reach while the panel stands open beside the map on a wide
 * enough screen; none while it is closed or reduced to its title bar (then it floats over the top like a bar, which
 * the camera keeps clear of; it reduces itself while the details need the room), nor on a phone, where it is a sheet.
 */
export function controlsReach(panel: {
  desktop: boolean
  open: boolean
  reduced: boolean
}): number {
  return panel.desktop && panel.open && !panel.reduced ? CONTROLS_REACH : 0
}

/**
 * The room the panels keep at each side when the map is framed: both while enough map is left between them, else
 * the details side is given up (its panel starts reduced there), then the controls side.
 */
export function reservedSides(width: number, left: number, right: number) {
  if (width - left - right >= MIN_FRAMED_WIDTH) return { left, right }
  if (width - left >= MIN_FRAMED_WIDTH) return { left, right: 0 }
  return { left: 0, right: 0 }
}

/** The legend docks along the bottom only where it gets at least this much width; otherwise it sits in the controls */
export const DOCK_MIN_WIDTH = 520

/** Below this width the controls fold to their title bar while the details are open, so the map keeps its room */
export const CROWDED_WIDTH = 1200

/** The footer's height along the bottom of the map, in pixels (`min-h-8`) */
export const FOOTER_HEIGHT = 32

/** Room kept below a floating panel for the footer (its 2 rem and a gap), so its text is never covered */
export const FOOTER_ROOM = '2.75rem'

/** From this width the breadcrumb floats along the top between the panels; narrower, it sits in the controls */
export const BREADCRUMB_FLOATS = 1280

/** The legend bar shows only on a page at least this wide */
export const LEGEND_MIN_PAGE_WIDTH = 1100
