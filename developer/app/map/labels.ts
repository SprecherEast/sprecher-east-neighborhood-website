export type Box = { x: number; y: number; w: number; h: number }

export type LabelBox = Box & {
  id: number
  priority: number
  must?: boolean
  /** Other places to try, in order, when the first (`x`, `y`) is taken; same size */
  options?: readonly { x: number; y: number }[]
}

/** Space kept clear around a label, in pixels, so it never touches another or a node */
const GAP = 3
/** The grid the taken boxes are filed in, so each try looks only at its neighbours */
const CELL = 64

const touches = (a: Box, b: Box) =>
  a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + b.h + GAP && b.y < a.y + a.h + GAP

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
  /** How many taken boxes this one touches, each counted once */
  count(box: Box): number {
    const seen = new Set<Box>()
    this.each(box, (key) => {
      for (const other of this.cells.get(key) ?? []) if (touches(box, other)) seen.add(other)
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
    const free = tries.find((at) => !taken.hits({ ...at, w: label.w, h: label.h }))
    const fewest = () =>
      tries.reduce((best, at) =>
        taken.count({ ...at, w: label.w, h: label.h }) <
        taken.count({ ...best, w: label.w, h: label.h })
          ? at
          : best,
      )
    const at = free ?? (label.must ? fewest() : null)
    if (!at) continue
    const box = { ...label, x: at.x, y: at.y }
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
