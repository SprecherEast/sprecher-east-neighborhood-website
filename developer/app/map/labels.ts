export type LabelBox = {
  id: number
  x: number
  y: number
  w: number
  h: number
  priority: number
  must?: boolean
}

const touches = (a: LabelBox, b: LabelBox) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/**
 * The labels to draw: highest priority first, each kept only if it does not overlap one already kept. A label
 * that `must` show is kept and the ones it covers are dropped, so a selected node is never left unnamed.
 */
export function chooseLabels(candidates: readonly LabelBox[]): number[] {
  const ordered = [...candidates].sort(
    (a, b) =>
      Number(Boolean(b.must)) - Number(Boolean(a.must)) || b.priority - a.priority || a.id - b.id,
  )
  const kept: LabelBox[] = []
  for (const label of ordered) {
    if (label.must || !kept.some((other) => touches(label, other))) kept.push(label)
  }
  const mustBoxes = kept.filter((l) => l.must)
  return kept.filter((l) => l.must || !mustBoxes.some((m) => touches(l, m))).map((l) => l.id)
}

/** The owner's rule for when a name is shown: the root and modules always, groups from a middle zoom, all when close. */
export function labelWanted(node: { depth: number; ring: boolean }, zoom: number): boolean {
  if (node.depth <= 1) return true
  if (node.ring) return zoom >= 0.35
  return zoom >= 0.9
}

export function shorten(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`
}
