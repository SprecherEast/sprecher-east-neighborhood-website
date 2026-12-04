/** The overview, to the agreed spec: its size (smaller on a phone), the room round the map and how it is drawn. */
export const MINIMAP = {
  size: { w: 220, h: 150 },
  phone: { w: 150, h: 100 },
  /** Room kept round the map, in graph units */
  pad: 80,
  treeAlpha: 0.25,
  treeWidth: 1,
  /** A dot's strength as a share of its node's, its smallest radius and its radius as a share of the node's, scaled */
  dotAlpha: 0.9,
  dotMin: 1.2,
  dotScale: 1.2,
  /** The rectangle for the part on screen: its fill as a share of the accent, and its stroke */
  viewFill: 0.08,
  viewStroke: { alpha: 0.75, width: 1.2 },
  /** The overview is redrawn at most this often, in ms: every other frame */
  everyMs: 33,
}

/** Below this drawing width, in CSS pixels, the overview is the phone's smaller one. */
export const PHONE_PX = 768

/** Whether the overview shows: in the flat view only, and on a phone not while the details are open. */
export const overviewShown = ({
  dimension,
  desktop,
  detailsOpen,
}: {
  dimension: '2d' | '3d'
  desktop: boolean
  detailsOpen: boolean
}) => dimension === '2d' && (desktop || !detailsOpen)

export const minimapSize = (phone: boolean) => (phone ? MINIMAP.phone : MINIMAP.size)

/** A dot's radius in the overview, in CSS pixels, for a node of radius `r` at the overview's scale. */
export const dotRadius = (r: number, scale: number) =>
  Math.max(MINIMAP.dotMin, r * scale * MINIMAP.dotScale)

/** How much room, in graph units, a map of one node gets along an axis, so it sits in the middle of the overview. */
const MIN_SPAN = 400

/** How the graph maps into the minimap: a scale and an offset, and where the nodes lie, in CSS pixels. */
export type MiniFrame = {
  scale: number
  ox: number
  oy: number
  /** The box round every node in the minimap */
  nodes: { x0: number; y0: number; x1: number; y1: number }
}

/**
 * How the whole graph fits the minimap: the box around the nodes alone, with `pad` graph units round it, scaled to
 * fit inside `w` x `h`, centred. The part on screen is left out, so moving the view never moves the frame under the
 * pointer.
 */
export function miniFrame(
  points: readonly { x?: number; y?: number }[],
  w: number,
  h: number,
  pad = MINIMAP.pad,
): MiniFrame | null {
  let lo = { x: Infinity, y: Infinity }
  let hi = { x: -Infinity, y: -Infinity }
  const take = (x: number, y: number) => {
    lo = { x: Math.min(lo.x, x), y: Math.min(lo.y, y) }
    hi = { x: Math.max(hi.x, x), y: Math.max(hi.y, y) }
  }
  for (const p of points) if (p.x !== undefined && p.y !== undefined) take(p.x, p.y)
  if (lo.x === Infinity) return null
  // a map of one node (or of nodes in one line) is given room along that axis, around its middle
  for (const axis of ['x', 'y'] as const)
    if (hi[axis] - lo[axis] < 1) {
      const mid = (lo[axis] + hi[axis]) / 2
      lo = { ...lo, [axis]: mid - MIN_SPAN / 2 }
      hi = { ...hi, [axis]: mid + MIN_SPAN / 2 }
    }
  const spanX = hi.x - lo.x + 2 * pad
  const spanY = hi.y - lo.y + 2 * pad
  const scale = Math.min(w / spanX, h / spanY)
  const ox = (w - (hi.x - lo.x) * scale) / 2 - lo.x * scale
  const oy = (h - (hi.y - lo.y) * scale) / 2 - lo.y * scale
  return {
    scale,
    ox,
    oy,
    nodes: {
      x0: lo.x * scale + ox,
      y0: lo.y * scale + oy,
      x1: hi.x * scale + ox,
      y1: hi.y * scale + oy,
    },
  }
}

/** A point of the minimap (CSS pixels from its top left) as a point of the graph. */
export function miniToGraph(frame: MiniFrame, x: number, y: number) {
  return { x: (x - frame.ox) / frame.scale, y: (y - frame.oy) / frame.scale }
}

type Box = { x: number; y: number; w: number; h: number }

/** The rectangle of the part on screen (`port`, in graph units) in the minimap `w` x `h`, kept inside it. */
export function viewRect(frame: MiniFrame, port: Box, w: number, h: number): Box | null {
  const x0 = port.x * frame.scale + frame.ox
  const y0 = port.y * frame.scale + frame.oy
  const x = Math.max(0, x0)
  const y = Math.max(0, y0)
  const right = Math.min(w, x0 + port.w * frame.scale)
  const bottom = Math.min(h, y0 + port.h * frame.scale)
  if (right <= x || bottom <= y) return null
  return { x, y, w: right - x, h: bottom - y }
}
