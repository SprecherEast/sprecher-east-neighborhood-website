/** A rectangle on screen, in CSS pixels from the top left of the drawing. */
export type Rect = { x: number; y: number; w: number; h: number }

/** A node as the fit sees it: where it is and how big. */
export type FitNode = { x?: number; y?: number; radius: number }

/** Room kept around what is framed, in CSS pixels. */
export const FIT_MARGIN = 20
/** The height of a name pill and its gap, in CSS pixels. */
export const LABEL_ROOM = 28

/** The least room worth framing in, each way: a node's margin and a name's height on either side. */
export const MIN_ROOM = 2 * (FIT_MARGIN + LABEL_ROOM)

/** Whether `free` leaves enough room to frame anything in; a sliver at an edge (a sheet over the rest) does not. */
export const canFrame = (free: Rect) => free.w >= MIN_ROOM && free.h >= MIN_ROOM

/** Room the fit leaves in the free rectangle, in CSS pixels: sideways in all, above and below in all. */
const FIT_ROOM = { x: 120, y: 140 } as const
/** In a room narrower than this (a phone), the sideways room is `NARROW_SHARE` of it, for names that stand out at the sides. */
const NARROW = 500
const NARROW_SHARE = 0.4
/** The fitted box reaches this far below its lowest part, for the name under it. */
const BELOW = 20

/**
 * The zoom and the centre that show every node of `nodes` inside `free`: the part of the drawing (`width` by
 * `height`) no panel, bar or legend covers. The box is the nodes' bounding box with their radii (and 20 more below),
 * and the zoom is the smaller of the free room less 120 across (less 40% of it on a room under 500 wide, a phone, where the long names of the first ring reach past the nodes) the box's width and less 140 down its height, held
 * between the limits; the box goes to the middle of the free room.
 */
export function fitView(
  nodes: readonly FitNode[],
  free: Rect,
  width: number,
  height: number,
  limits: { minZoom: number; maxZoom: number },
): { k: number; x: number; y: number } | null {
  const placed = nodes.filter((n) => n.x !== undefined && n.y !== undefined)
  if (placed.length === 0 || free.w <= 0 || free.h <= 0) return null
  const lo = { x: Infinity, y: Infinity }
  const hi = { x: -Infinity, y: -Infinity }
  for (const n of placed) {
    lo.x = Math.min(lo.x, (n.x ?? 0) - n.radius)
    lo.y = Math.min(lo.y, (n.y ?? 0) - n.radius)
    hi.x = Math.max(hi.x, (n.x ?? 0) + n.radius)
    hi.y = Math.max(hi.y, (n.y ?? 0) + n.radius + BELOW)
  }
  const [w, h] = [hi.x - lo.x, hi.y - lo.y]
  const roomX = free.w < NARROW ? Math.max(FIT_ROOM.x, free.w * NARROW_SHARE) : FIT_ROOM.x
  const fit = Math.min(
    (free.w - roomX) / Math.max(w, 1e-6),
    (free.h - FIT_ROOM.y) / Math.max(h, 1e-6),
  )
  const k = Math.min(limits.maxZoom, Math.max(limits.minZoom, fit))
  const shiftX = free.x + free.w / 2 - width / 2
  const shiftY = free.y + free.h / 2 - height / 2
  return { k, x: (lo.x + hi.x) / 2 - shiftX / k, y: (lo.y + hi.y) / 2 - shiftY / k }
}

/**
 * The room left free by what floats over the drawing (`overlays`, each a screen rectangle): the largest rectangle
 * that avoids every overlay, each kept clear from whichever side (above, below, left or right of it) leaves the
 * most room, so a panel in a corner costs a band beside it or under it, whichever is smaller. A tall overlay at one
 * side is a side panel, which the drawing is already sized around; a sheet across nearly the whole width (the
 * details on a phone) counts however tall it is. The result is relative to the drawing's top left.
 */
export function freeRoom(drawing: Rect, overlays: readonly Rect[]): Rect {
  const over = overlays
    .filter((o) => {
      const across =
        Math.min(o.x + o.w, drawing.x + drawing.w) - Math.max(o.x, drawing.x) > 0 &&
        Math.min(o.y + o.h, drawing.y + drawing.h) - Math.max(o.y, drawing.y) > 0
      const side = o.h > drawing.h * 0.45 && o.w < drawing.w * 0.75
      return across && !side
    })
    .map((o) => ({ x: o.x - drawing.x, y: o.y - drawing.y, w: o.w, h: o.h }))
  let best: Rect = { x: 0, y: 0, w: drawing.w, h: drawing.h }
  let most = -1
  // every way of keeping clear of each overlay (four sides each; there are only a few overlays)
  const visit = (i: number, r: { x0: number; y0: number; x1: number; y1: number }) => {
    if (r.x1 <= r.x0 || r.y1 <= r.y0) return
    if (i === over.length) {
      const area = (r.x1 - r.x0) * (r.y1 - r.y0)
      if (area > most) [most, best] = [area, { x: r.x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 }]
      return
    }
    const o = over[i]
    // an overlay already outside the room costs nothing
    if (o.x >= r.x1 || o.x + o.w <= r.x0 || o.y >= r.y1 || o.y + o.h <= r.y0) return visit(i + 1, r)
    visit(i + 1, { ...r, y0: Math.max(r.y0, o.y + o.h) })
    visit(i + 1, { ...r, y1: Math.min(r.y1, o.y) })
    visit(i + 1, { ...r, x0: Math.max(r.x0, o.x + o.w) })
    visit(i + 1, { ...r, x1: Math.min(r.x1, o.x) })
  }
  visit(0, { x0: 0, y0: 0, x1: drawing.w, y1: drawing.h })
  return most < 0 ? { x: 0, y: 0, w: drawing.w, h: 0 } : best
}
