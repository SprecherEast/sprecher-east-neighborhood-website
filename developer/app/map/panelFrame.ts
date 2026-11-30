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
export const PANEL_GAP = 12
/** The controls panel's width when it opens, and the details panel's */
export const CONTROLS_WIDTH = 344
export const DETAILS_WIDTH = 392
/** How far in from the left the controls reach, and from the right the details, with the gap beside each */
export const CONTROLS_REACH = PANEL_GAP * 2 + CONTROLS_WIDTH
export const DETAILS_REACH = PANEL_GAP * 2 + DETAILS_WIDTH
/** How far in from the right the overview map reaches (its width, `w-48`, and the gaps beside it) */
export const OVERVIEW_REACH = 192 + PANEL_GAP * 2

/** The narrowest stretch of map worth framing between the panels, in pixels */
export const MIN_FRAMED_WIDTH = 200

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
export const DOCK_MIN_WIDTH = 560

/** Below this width the controls fold to their title bar while the details are open, so the map keeps its room */
export const CROWDED_WIDTH = 1200

/** How tall a panel folded to its title bar stands from the top of the map, gap included, in pixels */
export const FOLDED_PANEL_HEIGHT = 72

/** Room kept below a floating panel for the footer (its 2 rem and a gap), so its text is never covered */
export const FOOTER_ROOM = '2.75rem'
