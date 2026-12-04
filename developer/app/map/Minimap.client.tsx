'use client'

import React, { useCallback, useEffect, useRef, type RefObject } from 'react'

import { cn } from '@/platform/lib/cn'
import { GLASS_SURFACE } from '@/platform/ui/glassSurface'

import type { GraphHandle } from './graphTypes'
import { fadedLevel } from './fade'
import {
  dotRadius,
  MINIMAP,
  miniFrame,
  miniToGraph,
  minimapSize,
  PHONE_PX,
  viewRect,
  type MiniFrame,
} from './minimap'
import { nodeColour, type Look } from './paint2d'
import { withAlpha } from './palette'
import type { View } from './view'
import { endId } from './view'

/** How far in from the drawing's right edge the overview reaches, with its padding and gap (for the legend). */
export const MINIMAP_REACH = MINIMAP.size.w + 12 + 12 + 12

/**
 * The overview at the bottom right (smaller on a phone): the lines of the drill-down faintly, every node a dot in its
 * colour (faded like the node), and a rectangle for the part on screen. A click or a drag in it moves the view
 * there; the frame is held during a drag. Redrawn, at most every other frame, whenever the camera or the layout moves
 * (`subscribe`), never on its own, so an idle map stays idle.
 */
export function Minimap({
  graph,
  view,
  look,
  subscribe,
  width,
}: {
  graph: RefObject<GraphHandle | null>
  view: View
  look: Look
  subscribe: (draw: () => void) => () => void
  /** The drawing's width: a phone's gets the smaller overview */
  width: number
}) {
  const { w: W, h: H } = minimapSize(width < PHONE_PX)
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<MiniFrame | null>(null)
  const dragging = useRef(false)
  const latest = useRef({ view, look, W, H })
  latest.current = { view, look, W, H }

  const draw = useCallback(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const { view: v, look: l, W: w, H: h } = latest.current
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    if (el.width !== w * ratio || el.height !== h * ratio) {
      el.width = w * ratio
      el.height = h * ratio
    }
    const port = graph.current?.viewport() ?? null
    // while the reader drags, the frame is held, so the same pixel keeps meaning the same graph point
    const f = dragging.current && frame.current ? frame.current : miniFrame(v.nodes, w, h)
    frame.current = f
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, w, h)
    if (!f) return
    const at = (x = 0, y = 0) => [x * f.scale + f.ox, y * f.scale + f.oy] as const
    const byId = new Map(v.nodes.map((n) => [n.id, n]))
    const dim = (id: string) => (!l.focus || l.focus.nodes.has(id) ? 1 : fadedLevel(l.focus))
    ctx.lineWidth = MINIMAP.treeWidth
    for (const link of v.links) {
      if (!link.tree) continue
      const a = byId.get(endId(link.source))
      const b = byId.get(endId(link.target))
      if (!a || !b) continue
      ctx.strokeStyle = withAlpha(nodeColour(b, l), MINIMAP.treeAlpha)
      ctx.beginPath()
      ctx.moveTo(...at(a.x, a.y))
      ctx.lineTo(...at(b.x, b.y))
      ctx.stroke()
    }
    for (const node of v.nodes) {
      ctx.fillStyle = withAlpha(nodeColour(node, l), dim(node.id) * MINIMAP.dotAlpha)
      ctx.beginPath()
      ctx.arc(...at(node.x, node.y), dotRadius(node.radius, f.scale), 0, Math.PI * 2)
      ctx.fill()
    }
    const rect = port ? viewRect(f, port, w, h) : null
    if (rect) {
      ctx.fillStyle = withAlpha(l.palette.primary, MINIMAP.viewFill)
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h)
      ctx.strokeStyle = withAlpha(l.palette.foreground, MINIMAP.viewStroke.alpha)
      ctx.lineWidth = MINIMAP.viewStroke.width
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h)
    }
  }, [graph])

  // redrawn at most every other frame, the last change always drawn
  useEffect(() => {
    let last = 0
    let later: number | undefined
    const throttled = () => {
      const now = performance.now()
      window.clearTimeout(later)
      if (now - last >= MINIMAP.everyMs) {
        last = now
        draw()
      } else later = window.setTimeout(throttled, MINIMAP.everyMs - (now - last))
    }
    const off = subscribe(throttled)
    return () => {
      off()
      window.clearTimeout(later)
    }
  }, [subscribe, draw])
  useEffect(draw, [draw, view, look, W, H])

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const f = frame.current
    if (!f) return
    const box = e.currentTarget.getBoundingClientRect()
    const p = miniToGraph(f, e.clientX - box.left, e.clientY - box.top)
    graph.current?.centerAt(p.x, p.y, e.type === 'pointerdown' ? 300 : 0)
    draw()
  }

  return (
    <div
      data-map-overlay
      className={cn('absolute right-3 bottom-11 z-20 rounded-xl p-1.5', GLASS_SURFACE)}
    >
      <p className="px-1 pb-1 text-[0.6875rem] font-semibold tracking-wider text-muted-foreground uppercase">
        Overview
      </p>
      <canvas
        ref={canvas}
        aria-label="Overview of the whole map: click or drag to move the view"
        role="img"
        style={{ width: W, height: H }}
        className="block cursor-crosshair touch-none rounded-lg"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          dragging.current = true
          move(e)
        }}
        onPointerUp={() => {
          dragging.current = false
          draw()
        }}
        onPointerCancel={() => {
          dragging.current = false
        }}
        onPointerMove={(e) => {
          if (e.buttons) move(e)
        }}
      />
    </div>
  )
}
