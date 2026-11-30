/** How the graph maps into the minimap: a scale and an offset, in CSS pixels. */
export type MiniFrame = { scale: number; ox: number; oy: number }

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
