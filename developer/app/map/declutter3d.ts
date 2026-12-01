import { Vector3, type PerspectiveCamera } from 'three'

import type { Rect } from './fitView'
import {
  inset,
  LABEL_EDGE,
  labelSpots,
  placeLabels,
  type LabelCandidate,
  type Spot,
} from './labelPlan'
import { fontPx } from './paint2d'
import type { Parts, WithObject } from './three3d'
import type { ViewNode } from './view'

const point = new Vector3()

/** The priority the selected part's name has (`labelPriority`), the one name that is never hidden. */
const SELECTED = 10_000

/** The side each name took last time, beside its sphere and over the spheres, so it keeps it while it is free. */
const sides = { clear: new Map<string, number>(), over: new Map<string, number>() }

/** A sphere on screen: its middle and radius in CSS pixels, or null when it is behind the camera. */
function onScreen(
  node: ViewNode,
  camera: PerspectiveCamera,
  width: number,
  height: number,
  focal: number,
) {
  point.set(node.x ?? 0, node.y ?? 0, node.z ?? 0)
  const depth = -point.clone().applyMatrix4(camera.matrixWorldInverse).z
  point.project(camera)
  if (point.z > 1 || depth <= 0) return null
  return {
    x: ((point.x + 1) / 2) * width,
    y: ((1 - point.y) / 2) * height,
    r: (node.radius * focal * height) / (2 * depth),
  }
}

/**
 * Places every 3D name beside its sphere, the same height on screen as in 2D: below, above, right or left of it,
 * or at one of its corners, off the other spheres, never over another name, inside the room nothing floats over
 * (`room`), the most important first (`placeLabels`); a name keeps its side while that side stays free. A name with
 * no room off the spheres is hidden until the reader turns or zooms, except the selected part's, which may lie over
 * a sphere though never over another name; one behind the camera is hidden too. A long name slides along its side to stay inside the room. Run whenever the camera or the layout moves.
 */
export function declutter3d(
  nodes: readonly ViewNode[],
  camera: PerspectiveCamera,
  width: number,
  height: number,
  room?: Rect,
) {
  camera.updateMatrixWorld()
  // a sprite that keeps its size on screen is scaled in clip space: 2 is the full height of the view
  const focal = 1 / Math.tan(((camera.fov ?? 40) * Math.PI) / 360)
  const bounds = inset(room ?? { x: 0, y: 0, w: width, h: height }, LABEL_EDGE)
  // a long name slides along its side to stay inside the room rather than being lost
  const slide = (spot: Spot): Spot => ({
    ...spot,
    x: Math.min(Math.max(spot.x, bounds.x), bounds.x + bounds.w - spot.w),
  })
  const candidates: LabelCandidate[] = []
  const spheres: (Rect & { id: string })[] = []
  const sprites = new Map<
    string,
    { parts: Parts; at: { x: number; y: number }; w: number; h: number }
  >()
  for (const node of nodes as readonly WithObject[]) {
    const parts = node.__threeObj?.userData.parts as Parts | undefined
    const seen = onScreen(node, camera, width, height, focal)
    if (seen && parts && parts.body.opacity >= 1)
      spheres.push({
        id: node.id,
        x: seen.x - seen.r,
        y: seen.y - seen.r,
        w: seen.r * 2,
        h: seen.r * 2,
      })
    const label = parts?.label
    if (!parts || !label) continue
    const priority = label.userData.priority as number | null
    if (!seen || priority === null || priority === undefined) {
      label.visible = false
      continue
    }
    // a touch larger than in 2D: a sprite over the scene needs the extra weight to read
    const h = fontPx(node) * 1.7 * 1.15
    const w = h * parts.aspect
    label.scale.set(((2 * h) / (height * focal)) * parts.aspect, (2 * h) / (height * focal), 1)
    sprites.set(node.id, { parts, at: seen, w, h })
    candidates.push({
      id: node.id,
      priority: priority + (label.userData.required ? 100_000 : 0),
      // the selected node's name takes its place first, so the others make room around it
      required: priority >= SELECTED,
      // the four sides and the four corners beside it (a sprite has no leader line)
      spots: labelSpots(seen.x, seen.y, seen.r, w, h, 3).slice(0, 8).map(slide),
    })
  }
  const clear = placeLabels(candidates, spheres, bounds, sides.clear)
  const taken = [...clear].map(([id, spot]) => ({ id: `name:${id}`, ...spot }))
  // only the selected name may lie over a sphere; any other with no clear place waits until the reader turns or zooms
  const rest = candidates.filter((c) => !clear.has(c.id) && c.required)
  const over = placeLabels(rest, taken, bounds, sides.over)
  for (const [id, { parts, at, w, h }] of sprites) {
    const spot: Spot | undefined = clear.get(id) ?? over.get(id)
    if (!parts.label) continue
    parts.label.visible = spot !== undefined
    // the sprite stands at the sphere's middle; its centre point puts the pill on the chosen side
    if (spot) parts.label.center.set((at.x - spot.x) / w, (spot.y + h - at.y) / h)
  }
}
