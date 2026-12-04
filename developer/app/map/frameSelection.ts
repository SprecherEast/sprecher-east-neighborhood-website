import type { Rect } from './fitView'

import type { Eye } from './entrance'
type At = { x?: number; y?: number; radius?: number }

/** The zoom a framed selection may take, and the room kept at each side of it, in CSS pixels. */
export const FRAME_ZOOM = { min: 0.25, max: 1.4, alone: [0.9, 1.4] } as const
const SIDE_ROOM = 80
const TOP_ROOM = 150
const PAD = { x: 60, y: 30 } as const
/** How long a flight to a framed selection takes, and the pause before it is framed once more, in ms. */
export const FRAME_MS = 900
export const REFRAME_MS = 1300

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * The zoom and the centre that frame `part` with its frame set `others` (its tree children and the neighbours along
 * its other lines, the 24 nearest): centred on the part; alone, the zoom kept between 0.9 and 1.4; otherwise
 * `dx` and `dy` reach the farthest of the others, a radius and a margin further, and the zoom fits twice
 * that into the free room less its fixed room, between 0.25 and 1.4. `free` is the room nothing covers, in CSS pixels
 * from the top left of the `width` by `height` drawing.
 */
export function frameTarget(
  part: At,
  others: readonly At[],
  free: Rect,
  width: number,
  height: number,
  k: number,
): Eye {
  const [x, y] = [part.x ?? 0, part.y ?? 0]
  let zoom = clamp(k, FRAME_ZOOM.alone[0], FRAME_ZOOM.alone[1])
  if (others.length > 0) {
    const dx = Math.max(...others.map((o) => Math.abs((o.x ?? 0) - x) + (o.radius ?? 0) + PAD.x))
    const dy = Math.max(...others.map((o) => Math.abs((o.y ?? 0) - y) + (o.radius ?? 0) + PAD.y))
    zoom = clamp(
      Math.min((free.w - SIDE_ROOM) / (2 * dx), (free.h - TOP_ROOM) / (2 * dy)),
      FRAME_ZOOM.min,
      FRAME_ZOOM.max,
    )
  }
  // the part lands at the middle of the free room
  const shiftX = free.x + free.w / 2 - width / 2
  const shiftY = free.y + free.h / 2 - height / 2
  return { k: zoom, x: x - shiftX / zoom, y: y - shiftY / zoom }
}

/**
 * Whether the view already frames the selection well enough to stay put: the part within 15% of the free room's
 * middle, every part of the frame set (`onScreen`, each at its place on screen) inside the free room, 40 px from
 * its sides and 70 px from its top and bottom, and the zoom between 0.6 and twice the target's (at least 1.6).
 */
export function framedAlready(
  part: { x: number; y: number },
  onScreen: readonly { x: number; y: number }[],
  free: Rect,
  k: number,
  targetK: number,
): boolean {
  const [cx, cy] = [free.x + free.w / 2, free.y + free.h / 2]
  if (Math.abs(part.x - cx) > 0.15 * free.w || Math.abs(part.y - cy) > 0.15 * free.h) return false
  const inside = onScreen.every(
    (p) =>
      p.x >= free.x + 40 &&
      p.x <= free.x + free.w - 40 &&
      p.y >= free.y + 70 &&
      p.y <= free.y + free.h - 70,
  )
  return inside && k >= 0.6 * targetK && k <= Math.max(2 * targetK, 1.6)
}
