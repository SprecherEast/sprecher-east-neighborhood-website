import type { MutableRefObject, RefObject } from 'react'
import type { ForceGraphMethods } from 'react-force-graph-2d'

import { fitView, type FitNode } from './fitView'
import { labelBoxPx } from './labels2d'
import { frameTarget, framedAlready } from './frameSelection'
import type { GraphHandle, GraphProps } from './graphTypes'
import type { AlphaClock } from './specForce'
import { DRAG_ALPHA } from './spec'
import type { useStage2D } from './useStage2D'
import { WHEEL_ZOOM } from './useWheelZoom'
import type { ViewLink, ViewNode } from './view'

type Methods = ForceGraphMethods<ViewNode, ViewLink>

/** The zoom range of a fit, the opening's fit, a double-click's zoom, and the share of the way followed each frame. */
export const MIN_ZOOM = 0.08
const FIT_ZOOM = 1.4
const OPENING_ZOOM = 1
const DOUBLE_CLICK_ZOOM = 1.4
const FOLLOW_SHARE = 0.1
const OPENED_ZOOM = 1.1

/**
 * A node as the fit sees it, with the box of its name where that always shows (the centre, a domain); `box` measures
 * it (`labelBoxPx` on the page).
 */
export function fitNode(n: ViewNode, box: (n: ViewNode) => { w: number; h: number }): FitNode {
  const node = { x: n.x, y: n.y, radius: n.radius }
  return n.level === 'root' || n.level === 'module' ? { ...node, label: box(n) } : node
}

/** What the page asks of the flat map's camera: fits, frames, zooms and pans, made with `stage`'s flights. */
export function cameraHandle(
  fg: RefObject<Methods | undefined>,
  latest: MutableRefObject<GraphProps>,
  stageNow: MutableRefObject<ReturnType<typeof useStage2D>>,
  clock: RefObject<AlphaClock>,
): GraphHandle {
  return {
    fit: (ms, free, only, close, flyIn) => {
      const { data: d, width, height } = latest.current
      const nodes = only ? d.nodes.filter(only) : d.nodes
      const view = fitView(
        nodes.map((n) => fitNode(n, (x) => labelBoxPx(x, latest.current.look.palette))),
        free,
        width,
        height,
        // the opening is fitted at no more than 1; any other fit at up to 1.4
        { minZoom: MIN_ZOOM, maxZoom: flyIn ? OPENING_ZOOM : FIT_ZOOM },
      )
      if (!view) return
      stageNow.current.stop()
      if (flyIn && ms > 0) return stageNow.current.flyIn(view)
      stageNow.current.move(() => view, ms)
    },
    frame: (id, ids, free, ms, follow) => {
      const { data: d, width, height } = latest.current
      const [g, now] = [fg.current, stageNow.current]
      const node = d.nodes.find((n) => n.id === id)
      if (!g || !node) return
      const others = d.nodes.filter((n) => n.id !== id && ids.has(n.id))
      const k0 = g.zoom()
      const aim = () => frameTarget(node, others, free, width, height, k0)
      if (follow) return now.follow(aim(), FOLLOW_SHARE)
      now.stop()
      const target = aim()
      const at = (n: ViewNode) => g.graph2ScreenCoords(n.x ?? 0, n.y ?? 0)
      if (ms > 0 && framedAlready(at(node), others.map(at), free, k0, target.k)) return
      now.move(aim, ms)
    },
    fitOpened: (ids, free, ms) => {
      const { data: d, width, height } = latest.current
      const g = fg.current
      const view = fitView(
        d.nodes
          .filter((n) => ids.has(n.id))
          .map((n) => fitNode(n, (x) => labelBoxPx(x, latest.current.look.palette))),
        free,
        width,
        height,
        // no closer than the zoom now, or 1.1 where that is further out
        { minZoom: MIN_ZOOM, maxZoom: Math.max(g?.zoom() ?? 1, OPENED_ZOOM) },
      )
      if (!view) return
      stageNow.current.stop()
      stageNow.current.move(() => view, ms)
    },
    zoomTo: (id, ms) => {
      const g = fg.current
      const node = latest.current.data.nodes.find((n) => n.id === id)
      if (!g || !node) return
      stageNow.current.stop()
      const k = Math.max(g.zoom(), DOUBLE_CLICK_ZOOM)
      stageNow.current.move(() => ({ k, x: node.x ?? 0, y: node.y ?? 0 }), ms)
    },
    ready: stageNow.current.opened,
    stop: stageNow.current.stop,
    zoomAt: (factor, x, y) => {
      const g = fg.current
      if (!g) return
      stageNow.current.stop()
      const { width, height } = latest.current
      const k = Math.min(WHEEL_ZOOM.max, Math.max(WHEEL_ZOOM.min, g.zoom() * factor))
      // the graph point under the pointer stays under it
      const under = g.screen2GraphCoords(x, y)
      g.zoom(k, 0)
      g.centerAt(under.x - (x - width / 2) / k, under.y - (y - height / 2) / k, 0)
    },
    zoomBy: (factor, ms) => {
      stageNow.current.stop()
      fg.current?.zoom(fg.current.zoom() * factor, ms)
    },
    panBy: (dx, dy, ms) => {
      stageNow.current.stop()
      const at = fg.current?.centerAt()
      const k = fg.current?.zoom() ?? 1
      if (at) fg.current?.centerAt(at.x - dx / k, at.y - dy / k, ms)
    },
    pause: () => fg.current?.pauseAnimation(),
    resume: () => fg.current?.resumeAnimation(),
    unpinAll: () => {
      for (const node of latest.current.data.nodes) node.fx = node.fy = undefined
      clock.current.reheat(DRAG_ALPHA)
      fg.current?.d3ReheatSimulation()
    },
    viewport: () => {
      const g = fg.current
      if (!g) return null
      const { width, height } = latest.current
      const a = g.screen2GraphCoords(0, 0)
      const b = g.screen2GraphCoords(width, height)
      return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }
    },
    toScreen: (x, y) => fg.current?.graph2ScreenCoords(x, y) ?? null,
    centerAt: (x, y, ms) => fg.current?.centerAt(x, y, ms),
  }
}
