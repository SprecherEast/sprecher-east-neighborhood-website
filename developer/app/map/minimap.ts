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
 * How the whole graph fits the minimap: the box around the nodes alone, scaled to fit inside `w` × `h` less `pad`,
 * centred. The part on screen is left out, so moving the view never moves the frame under the pointer.
 */
export function miniFrame(
  points: readonly { x?: number; y?: number }[],
  w: number,
  h: number,
  pad = 8,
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
  const spanX = hi.x - lo.x
  const spanY = hi.y - lo.y
  const scale = Math.min((w - 2 * pad) / spanX, (h - 2 * pad) / spanY)
  const ox = (w - spanX * scale) / 2 - lo.x * scale
  const oy = (h - spanY * scale) / 2 - lo.y * scale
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

/**
 * The rectangle of the part on screen (`port`, in graph units) in the minimap `w` × `h`, kept inside it; null while
 * every node is on screen, where a rectangle wider than the overview would show only as two stray lines.
 */
export function viewRect(frame: MiniFrame, port: Box, w: number, h: number): Box | null {
  const x0 = port.x * frame.scale + frame.ox
  const y0 = port.y * frame.scale + frame.oy
  const x1 = x0 + port.w * frame.scale
  const y1 = y0 + port.h * frame.scale
  const n = frame.nodes
  if (x0 <= n.x0 && y0 <= n.y0 && x1 >= n.x1 && y1 >= n.y1) return null
  const edge = 1
  const x = Math.max(edge, x0)
  const y = Math.max(edge, y0)
  const right = Math.min(w - edge, x1)
  const bottom = Math.min(h - edge, y1)
  if (right <= x || bottom <= y) return null
  return { x, y, w: right - x, h: bottom - y }
}
