/** A rectangle on screen, in CSS pixels from the top left of the drawing. */
export type Rect = { x: number; y: number; w: number; h: number }

/**
 * A node as the fit sees it: where it is, how big, how wide its name is on screen (0 when it has none), and whether
 * its name runs outward along its spoke (the mind map), so it may reach that far on any side.
 */
export type FitNode = { x?: number; y?: number; radius: number; labelPx: number; radial?: boolean }

/** The most of the free width kept at each side for a name along a spoke; a longer one gives way (`fitSpokes`). */
export const SPOKE_SHARE = 0.22

/** Room kept around what is framed, in CSS pixels. */
export const FIT_MARGIN = 20
/** The height of a name pill and its gap, in CSS pixels (`FONT_PX` × 1.7 plus the gap). */
export const LABEL_ROOM = 28

/**
 * The zoom and the centre that show every node of `nodes`, with its size and its name, inside `free`: the part of
 * the drawing (`width` × `height`) no panel, bar or legend covers. Each name is centred under or beside its node,
 * so each node needs half its name's width at either side and a name's height above and below. The closest zoom
 * (within `minZoom` and `maxZoom`) at which all of that fits is found by halving; the centre is the graph point to
 * put in the middle of the drawing, so that the nodes land in the middle of `free`.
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
  // the screen span the nodes take at zoom `k`, along x or y, and where it starts
  const span = (k: number, axis: 'x' | 'y') => {
    let lo = Infinity
    let hi = -Infinity
    for (const n of placed) {
      const at = (axis === 'x' ? (n.x ?? 0) : (n.y ?? 0)) * k
      const name = n.radial
        ? Math.min(n.labelPx, free.w * SPOKE_SHARE)
        : axis === 'x'
          ? n.labelPx / 2
          : n.labelPx > 0
            ? LABEL_ROOM
            : 0
      const reach = n.radius * k + name
      lo = Math.min(lo, at - reach)
      hi = Math.max(hi, at + reach)
    }
    return { lo, size: hi - lo }
  }
  const fits = (k: number) =>
    span(k, 'x').size <= free.w - 2 * FIT_MARGIN && span(k, 'y').size <= free.h - 2 * FIT_MARGIN
  let k = limits.minZoom
  if (fits(limits.maxZoom)) k = limits.maxZoom
  else {
    let lo = limits.minZoom
    let hi = limits.maxZoom
    for (let i = 0; i < 32; i++) {
      const mid = (lo + hi) / 2
      if (fits(mid)) lo = mid
      else hi = mid
    }
    k = lo
  }
  const sx = span(k, 'x')
  const sy = span(k, 'y')
  // the graph point whose screen position is the middle of the span goes to the middle of the free room
  const midX = (sx.lo + sx.size / 2) / k
  const midY = (sy.lo + sy.size / 2) / k
  const shiftX = free.x + free.w / 2 - width / 2
  const shiftY = free.y + free.h / 2 - height / 2
  return { k, x: midX - shiftX / k, y: midY - shiftY / k }
}

/**
 * The room left free by what floats over the drawing (`overlays`, each a screen rectangle): a short overlay in the
 * top half keeps the space above its bottom edge, one in the bottom half the space below its top edge. Overlays
 * taller than nearly half the drawing and not across most of its width are side panels, which the drawing is
 * already sized around; a sheet across the width (the details on a phone) counts however tall it is.
 */
export function freeRoom(drawing: Rect, overlays: readonly Rect[]): Rect {
  let top = 0
  let bottom = 0
  for (const o of overlays) {
    const across =
      Math.min(o.x + o.w, drawing.x + drawing.w) - Math.max(o.x, drawing.x) > 0 &&
      Math.min(o.y + o.h, drawing.y + drawing.h) - Math.max(o.y, drawing.y) > 0
    // a tall panel at one side is a side panel; a sheet across nearly the whole width covers the map, however tall
    const side = o.h > drawing.h * 0.45 && o.w < drawing.w * 0.75
    if (!across || side) continue
    if (o.y + o.h / 2 < drawing.y + drawing.h / 2) top = Math.max(top, o.y + o.h - drawing.y)
    else bottom = Math.max(bottom, drawing.y + drawing.h - o.y)
  }
  return { x: 0, y: top, w: drawing.w, h: Math.max(0, drawing.h - top - bottom) }
}
