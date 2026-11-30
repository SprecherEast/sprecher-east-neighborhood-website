import { Vector3, type PerspectiveCamera } from 'three'

import { placeLabels, type LabelCandidate } from './labelPlan'
import { FONT_PX } from './paint2d'
import type { Parts, WithObject } from './three3d'
import type { ViewNode } from './view'

const point = new Vector3()

/**
 * Sizes every 3D name to the same height on screen as in 2D, and shows only those that cover no name already
 * placed, the most important first (`placeLabels`), so names never overlap whatever the camera does. A name behind
 * the camera is hidden. Run whenever the camera or the layout moves.
 */
export function declutter3d(
  nodes: readonly ViewNode[],
  camera: PerspectiveCamera,
  width: number,
  height: number,
) {
  // a sprite that keeps its size on screen is scaled in clip space: 2 is the full height of the view
  const focal = 1 / Math.tan(((camera.fov ?? 40) * Math.PI) / 360)
  const candidates: LabelCandidate[] = []
  const sprites = new Map<string, Parts>()
  for (const node of nodes as readonly WithObject[]) {
    const parts = node.__threeObj?.userData.parts as Parts | undefined
    const label = parts?.label
    if (!parts || !label) continue
    const priority = label.userData.priority as number | null
    if (priority === null || priority === undefined) continue
    // a touch larger than in 2D: a sprite over a lit sphere needs the extra weight to read
    const px = (node.part < 0 ? FONT_PX.cluster : FONT_PX.part) * 1.7 * 1.15
    const h = (2 * px) / (height * focal)
    label.scale.set(h * parts.aspect, h, 1)
    label.getWorldPosition(point)
    point.project(camera)
    if (point.z > 1) {
      label.visible = false
      continue
    }
    const sx = ((point.x + 1) / 2) * width
    const sy = ((1 - point.y) / 2) * height
    const w = px * parts.aspect
    sprites.set(node.id, parts)
    candidates.push({
      id: node.id,
      priority: priority + (label.userData.required ? 100_000 : 0),
      // in 3D a name never overlaps another: one that must be shown wins its place first, the rest give way
      required: false,
      spots: [{ x: sx - w / 2, y: sy + px * 0.15, w, h: px, leader: false }],
    })
  }
  const shown = placeLabels(candidates, [])
  for (const [id, parts] of sprites) if (parts.label) parts.label.visible = shown.has(id)
}
