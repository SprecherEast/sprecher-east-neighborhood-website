export type Box = {
  x: number
  y: number
  w: number
  h: number
  /** The part an obstacle belongs to: its own name may sit on it */
  owner?: number
  /** A round part: only the disc inside the box is taken, not the box's corners */
  round?: boolean
}

export type LabelBox = Box & {
  id: number
  priority: number
  must?: boolean
  /** Other places to try, in order, when the first (`x`, `y`) is taken; same size */
  options?: readonly { x: number; y: number }[]
  /** Where a name that must show goes when none of its places is free (the root: on its own disc) */
  fallback?: { x: number; y: number }
}

/** Space kept clear around a label, in pixels, so it never touches another or a node */
const GAP = 3
/** The grid the taken boxes are filed in, so each try looks only at its neighbours */
const CELL = 64

const boxesTouch = (a: Box, b: Box, gap: number) =>
  a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap

/** Whether a box comes within the gap of a disc: the nearest point of the box to the disc's centre. */
function boxTouchesDisc(a: Box, disc: Box, gap: number) {
  const r = disc.w / 2
  const cx = disc.x + r
  const cy = disc.y + r
  const nx = Math.max(a.x, Math.min(cx, a.x + a.w))
  const ny = Math.max(a.y, Math.min(cy, a.y + a.h))
  return Math.hypot(cx - nx, cy - ny) < r + gap
}

/** Whether two boxes come within `gap` of each other; a part's own name never counts against it. */
const touches = (a: Box, b: Box, gap = GAP) => {
  if (a.owner !== undefined && a.owner === b.owner) return false
  if (b.round) return boxTouchesDisc(a, b, gap)
  if (a.round) return boxTouchesDisc(b, a, gap)
  return boxesTouch(a, b, gap)
}

/** Boxes filed by the grid cells they cover. */
class Taken {
  private cells = new Map<number, Box[]>()
  private each(box: Box, visit: (key: number) => void) {
    for (let cx = Math.floor(box.x / CELL); cx <= Math.floor((box.x + box.w) / CELL); cx++)
      for (let cy = Math.floor(box.y / CELL); cy <= Math.floor((box.y + box.h) / CELL); cy++)
        visit(cx * 73856093 + cy * 19349663)
  }
  add(box: Box) {
    this.each(box, (key) => {
      const list = this.cells.get(key)
      if (list) list.push(box)
      else this.cells.set(key, [box])
    })
  }
  hits(box: Box): boolean {
    let hit = false
    this.each(box, (key) => {
      if (!hit) hit = (this.cells.get(key) ?? []).some((other) => touches(box, other))
    })
    return hit
  }
  /** How many taken boxes this one truly overlaps (no gap), each counted once */
  count(box: Box): number {
    const seen = new Set<Box>()
    this.each(box, (key) => {
      for (const other of this.cells.get(key) ?? []) if (touches(box, other, 0)) seen.add(other)
    })
    return seen.size
  }
}

/**
 * Where the names go: the most important first, each at the first of its places that touches no name already placed
 * and no obstacle (the nodes and their count badges); a name with no free place is left out. A name that `must` show
 * (the selected or hovered part, the root) goes first, at its first free place, or where it covers the fewest things.
 */
export function chooseLabels(
  candidates: readonly LabelBox[],
  obstacles: readonly Box[] = [],
): LabelBox[] {
  const ordered = [...candidates].sort(
    (a, b) =>
      Number(Boolean(b.must)) - Number(Boolean(a.must)) || b.priority - a.priority || a.id - b.id,
  )
  const taken = new Taken()
  for (const box of obstacles) taken.add(box)
  const placed: LabelBox[] = []
  for (const label of ordered) {
    const tries = [{ x: label.x, y: label.y }, ...(label.options ?? [])]
    const sized = (at: { x: number; y: number }) => ({
      ...at,
      w: label.w,
      h: label.h,
      owner: label.id,
    })
    const free = tries.find((at) => !taken.hits(sized(at)))
    const fewest = () =>
      tries.reduce((best, at) => (taken.count(sized(at)) < taken.count(sized(best)) ? at : best))
    const at = free ?? (label.must ? (label.fallback ?? fewest()) : null)
    if (!at) continue
    const box = { ...label, x: at.x, y: at.y, owner: undefined }
    taken.add(box)
    placed.push(box)
  }
  return placed
}

/** The owner's rule for when a name is shown: the root and modules always, groups from a middle zoom, all when close. */
export function labelWanted(node: { depth: number; ring: boolean }, zoom: number): boolean {
  if (node.depth === 0 || (node.depth === 1 && node.ring)) return true
  if (node.ring) return zoom >= 0.35
  return zoom >= 0.9
}

export function shorten(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`
}
