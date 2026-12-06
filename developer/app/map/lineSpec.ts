import type { Focus } from './focus'
import type { Level } from './view'

/**
 * How a line looks, to the agreed spec: its curve, strength, width, dashes, the light that runs along it and what
 * lights it. Pure numbers and formulas; the painter (`flow2d.ts`) only applies them.
 */

/** What a relationship line stands for. It sets the line's dashes, its strength and whether it is a way to follow. */
export type LineType =
  | 'other'
  | 'data'
  | 'flow'
  | 'uses'
  | 'applies'
  | 'mention'
  | 'reference'
  | 'shares'
  | 'todo'
  | 'violation'

/** The bend of a line's curve, as a share of its length: tree lines barely, a traced path a little, others most. */
export const bendOf = ({ tree, traced = false }: { tree?: boolean; traced?: boolean }) =>
  traced ? 0.1 : tree ? 0.05 : 0.16

type Point = { x: number; y: number }

/** The control point of a quadratic curve: the middle of the line moved sideways by `bend` of its length. */
export const controlPoint = (a: Point, b: Point, bend: number): Point => ({
  x: (a.x + b.x) / 2 - (b.y - a.y) * bend,
  y: (a.y + b.y) / 2 + (b.x - a.x) * bend,
})

/** The point at `t` along the curve from `a` to `b` through `c`. */
export function pointAt(a: Point, c: Point, b: Point, t: number): Point {
  const u = 1 - t
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
  }
}

/** The direction of the curve at `t`, in radians. */
export function angleAt(a: Point, c: Point, b: Point, t: number): number {
  const u = 1 - t
  return Math.atan2(
    2 * u * (c.y - a.y) + 2 * t * (b.y - c.y),
    2 * u * (c.x - a.x) + 2 * t * (b.x - c.x),
  )
}

/** A tree line's alpha: stronger from the centre. */
export const treeAlpha = (from: Level) => (from === 'root' ? 0.5 : 0.32)

/** A tree line's width: widest from the centre, then from a domain, then below. */
export const treeWidth = (from: Level) => (from === 'root' ? 3.2 : from === 'module' ? 2.1 : 1.3)

/** The width a relationship line starts from, before it grows with its link count: data is the thinnest. */
export const baseWidthOf = (type: LineType) => (type === 'data' ? 0.9 : 1.1)

/** The width of a relationship line, growing with the log of how many relationships it stands for. */
export const lineWidthOf = (type: LineType, count: number, layer = '') =>
  layerBaseWidth(layer, type) + Math.log2(count + 1) * 0.9

/** The width a layer's line starts from: structure, whether a line of the drill-down or one between parts, is the thickest kind. */
export const layerBaseWidth = (layer: string, type: LineType) =>
  layer === 'structure' ? treeWidth('module') : baseWidthOf(type)

/**
 * The swatches show the map's widths with one modest emphasis, the same for every layer and never changing the map's
 * own: each base width is raised to `SWATCH_EMPHASIS` and scaled by `SWATCH_SCALE`, so the order is the map's, structure
 * is about 4.5 px, a plain line about 2 px and data about 1.5 px, a difference the eye can tell apart.
 */
export const SWATCH_EMPHASIS = 1.3
export const SWATCH_SCALE = 1.77
export const swatchWidth = (base: number) => SWATCH_SCALE * base ** SWATCH_EMPHASIS

/**
 * A layer's line as every swatch draws it, and the one definition of its width and dashes: structure is the
 * drill-down's own line (a domain's, the thickest kind), the others start from their type's base width. The map
 * draws from the same numbers (`treeWidth`, `baseWidthOf`, `DASHES`), so a swatch cannot differ from its line.
 */
export const swatchLine = (layer: string, type: LineType) => ({
  width: swatchWidth(layerBaseWidth(layer, type)),
  dash: DASHES[type],
})

/** The thin and the thick sample in the legend: a line with no more than its base width, and one of two links, at the swatch's emphasis. */
export const THICKNESS_SAMPLES = {
  thin: swatchWidth(lineWidthOf('other', 0)),
  thick: swatchWidth(lineWidthOf('other', 2)),
}

const ALPHA: Partial<Record<LineType, number>> = {
  violation: 0.85,
  todo: 0.8,
  mention: 0.28,
  data: 0.3,
  uses: 0.42,
  applies: 0.26,
}

/** A relationship line's alpha by type, and a reference line's 0.6 of it. */
export const lineAlpha = (type: LineType) =>
  (ALPHA[type] ?? 0.48) * (type === 'reference' ? 0.6 : 1)

/** The dash lengths of each type that has dashes; the rest are solid. */
export const DASHES: Partial<Record<LineType, readonly [number, number]>> = {
  todo: [6, 4],
  reference: [2, 5],
  shares: [7, 5],
  mention: [1.5, 5],
  uses: [4, 4],
  applies: [2, 5],
}

/** The canvas dash of a type at zoom `k`: its lengths divided by max(k, 0.5), or none for a solid line. */
export function dashFor(type: LineType, k: number): number[] {
  const dash = DASHES[type]
  const scale = Math.max(k, 0.5)
  return dash ? [dash[0] / scale, dash[1] / scale] : []
}

/**
 * Where the dashes march: only on hot lines (the agreed spec) or on every dashed line (how the map drew them before;
 * the owner chose `hot` as the default, on the issue). The one switch.
 */
export const DASH_MARCH: 'hot' | 'every' = 'hot'

/** Whether a line's dashes march now. */
export const marches = (hot: boolean, type: LineType, mode: 'hot' | 'every' = DASH_MARCH) =>
  (hot || mode === 'every') && type in DASHES

/** The canvas dash offset at `now` (ms) and zoom `k`. */
export const dashOffsetAt = (now: number, k: number) => -now / 40 / Math.max(k, 0.5)

/** A line is hot when it touches the centre of the focus and no path is traced. */
export const isHot = (key: string, focus: Pick<Focus, 'links' | 'traced'> | null) =>
  !!focus && !focus.traced && focus.links.has(key)

export const hotAlpha = (alpha: number) => Math.min(1, alpha * 2.1)
export const hotWidth = (width: number) => width * 1.5

/** A calm line is drawn at x 0.4 of its strength. */
export const CALM = 0.4

/**
 * Whether a line is calm: at the opening, with nothing in focus, only the first level stands out, the lines from the
 * centre to each domain; every other line, the areas' lines and the relationships between them, starts calm, in both
 * layouts and whatever the part count. A part in focus lights its own lines as it always did.
 */
export const isCalm = ({
  tree,
  fromLevel,
  focus,
}: {
  tree?: boolean
  fromLevel: Level
  focus: unknown
}) => !focus && !(tree && fromLevel === 'root')

/**
 * The alpha a line is drawn with: its own, times the dimmer of its two ends and the less grown of them; nothing
 * while an end has barely appeared.
 */
export function drawnAlpha({
  alpha,
  dims,
  aps,
  calm = false,
}: {
  alpha: number
  dims: readonly [number, number]
  aps: readonly [number, number]
  calm?: boolean
}) {
  const ap = Math.min(...aps)
  if (ap <= 0.01) return 0
  return alpha * (calm ? CALM : 1) * Math.min(...dims) * ap
}

/** A line's width as drawn at zoom `k`: it grows with the zoom only by its square root. */
export const screenWidth = (w: number, k: number) => w / Math.sqrt(Math.max(k, 0.35))

/** Where along a line its arrowhead sits (a way to follow only). */
export const ARROW_AT = 0.58
/** Where the second head sits on a line that runs both ways: it points back toward the start. */
export const ARROW_BACK_AT = 0.42
/** The arrowhead's size at zoom `k` for a line of width `w`. */
export const arrowSize = (w: number, k: number) => (5 + w) / Math.sqrt(Math.max(k, 0.35))

export const PARTICLE_SPEED = 0.00045
export const PARTICLE_COUNT = 3
export const PARTICLE_RADIUS = (k: number) => 2.6 / Math.sqrt(Math.max(k, 0.35))

/** The particles running one way (`direction` 1) or the other (-1) along a line at `now`: where, and how strong. */
export function particlesOf(now: number, direction: 1 | -1) {
  return Array.from({ length: PARTICLE_COUNT }, (_, i) => {
    const t = (now * PARTICLE_SPEED + i / PARTICLE_COUNT) % 1
    return { t: direction === 1 ? t : 1 - t, alpha: Math.sin(Math.PI * t) * 0.95 }
  })
}

/** A traced path: a warm glow under the line and the line on top; widths are divided by sqrt(k). */
export const TRACE = { glowAlpha: 0.22, glowWidth: 12, alpha: 0.95, width: 2.6 }
