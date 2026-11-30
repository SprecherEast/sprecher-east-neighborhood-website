import type { Rect } from './fitView'

/** The graph's extent and how it maps into a minimap of `w` × `h` CSS pixels, with `pad` all round. */
export type MiniFrame = { scale: number; ox: number; oy: number }

/**
 * How the whole graph fits the minimap: the box around the nodes (and the part on screen, so the viewport rectangle
 * always shows), scaled to fit inside `w` × `h` less `pad`, centred.
 */
export function miniFrame(
  points: readonly { x?: number; y?: number }[],
  viewport: Rect | null,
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
  if (viewport) {
    take(viewport.x, viewport.y)
    take(viewport.x + viewport.w, viewport.y + viewport.h)
  }
  const spanX = Math.max(1, hi.x - lo.x)
  const spanY = Math.max(1, hi.y - lo.y)
  const scale = Math.min((w - 2 * pad) / spanX, (h - 2 * pad) / spanY)
  return {
    scale,
    ox: (w - spanX * scale) / 2 - lo.x * scale,
    oy: (h - spanY * scale) / 2 - lo.y * scale,
  }
}

/** A point of the minimap (CSS pixels from its top left) as a point of the graph. */
export function miniToGraph(frame: MiniFrame, x: number, y: number) {
  return { x: (x - frame.ox) / frame.scale, y: (y - frame.oy) / frame.scale }
}
