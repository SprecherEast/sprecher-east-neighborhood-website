import { labelZoom } from './labelSpec'

/** A rectangle on screen, in CSS pixels from the top left of the drawing. */
export type Rect = { x: number; y: number; w: number; h: number }

/**
 * A node as the fit sees it: where it is and how big, and for a node whose name always shows (the centre, a domain)
 * that name's measured box on screen at zoom 1, in CSS pixels, which the fit keeps inside the room too.
 */
export type FitNode = { x?: number; y?: number; radius: number; label?: { w: number; h: number } }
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
/** The fitted box reaches this far below its lowest part, for the name under it. */
const BELOW = 20
/** The gap between a node and its name, in CSS pixels (`placements` in `labelPlace.ts`). */
const NAME_GAP = 5

/** How far a node and its name reach from the node's centre on screen at zoom `k`, each way, in CSS pixels. */
function reach(n: FitNode, k: number) {
  const r = n.radius * k
  if (!n.label) return { left: r, right: r, up: r, down: r + BELOW * k }
  const [w, h] = [n.label.w * labelZoom(k), n.label.h * labelZoom(k)]
  // a name sits centred under its node or over it, wherever the placing finds room
  const side = Math.max(r, w / 2)
  const tall = r + NAME_GAP + h
  return { left: side, right: side, up: tall, down: tall }
}

/** The box round every node and name on screen at zoom `k`, relative to the graph's origin, in CSS pixels. */
function screenBox(nodes: readonly FitNode[], k: number) {
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  for (const n of nodes) {
    const [x, y, e] = [(n.x ?? 0) * k, (n.y ?? 0) * k, reach(n, k)]
    box.x0 = Math.min(box.x0, x - e.left)
    box.x1 = Math.max(box.x1, x + e.right)
    box.y0 = Math.min(box.y0, y - e.up)
    box.y1 = Math.max(box.y1, y + e.down)
  }
  return box
}

/**
 * The zoom and the centre that show every node of `nodes` inside `free`: the part of the drawing (`width` by
 * `height`) no panel, bar or legend covers. Two rules hold at once, and the zoom is the closest that keeps both,
 * held between the limits. The nodes' bounding box with their radii (and 20 more below) fits the free room less 120
 * across and 140 down, as before; and every name that always shows (`FitNode.label`, measured, scaled with the zoom
 * as names are) fits inside the free room less a margin, centred under or over its node, so on a phone the names
 * of the first ring stay on screen. The box of nodes and names goes to the middle of the free room.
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
  // the room kept beside the nodes, for the names that come and go with the zoom, is never more than a quarter of
  // the room: on a phone the names that always show are measured instead (`fits`)
  const byNodes = Math.min(
    (free.w - Math.min(FIT_ROOM.x, free.w / 4)) / Math.max(w, 1e-6),
    (free.h - Math.min(FIT_ROOM.y, free.h / 4)) / Math.max(h, 1e-6),
  )
  const fits = (k: number) => {
    const box = screenBox(placed, k)
    return box.x1 - box.x0 <= free.w - 2 * FIT_MARGIN && box.y1 - box.y0 <= free.h - 2 * FIT_MARGIN
  }
  let k = Math.min(limits.maxZoom, Math.max(limits.minZoom, byNodes))
  // the names' box grows with the zoom: the closest zoom that keeps it inside, found by halving
  if (!fits(k)) {
    let [bad, good] = [k, limits.minZoom]
    if (fits(good)) {
      for (let i = 0; i < 30; i++) {
        const mid = (bad + good) / 2
        if (fits(mid)) good = mid
        else bad = mid
      }
    }
    k = good
  }
  const box = screenBox(placed, k)
  const shiftX = free.x + free.w / 2 - width / 2
  const shiftY = free.y + free.h / 2 - height / 2
  return { k, x: (box.x0 + box.x1) / 2 / k - shiftX / k, y: (box.y0 + box.y1) / 2 / k - shiftY / k }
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
