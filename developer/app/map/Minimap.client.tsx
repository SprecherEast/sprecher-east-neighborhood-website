'use client'

import React, { useCallback, useEffect, useRef, type RefObject } from 'react'

import { cn } from '@/platform/lib/cn'
import { GLASS_SURFACE } from '@/platform/ui/glassSurface'

import type { GraphHandle } from './graphTypes'
import { miniFrame, miniToGraph, viewRect, type MiniFrame } from './minimap'
import { nodeColour, type Look } from './paint2d'
import { withAlpha } from './palette'
import type { View } from './view'
import { endId } from './view'

const W = 200
const H = 128

/** How far in from the drawing's right edge the overview reaches, with its padding and gap (for the legend). */
export const MINIMAP_REACH = W + 12 + 12 + 12

/**
 * The overview at the bottom right: every node drawn as a dot in its colour, the lines faintly, and a rectangle for
 * the part on screen. A click or a drag in it moves the view there; the frame is held during a drag. Redrawn whenever the camera or the layout
 * moves (`subscribe`), never on its own, so an idle map stays idle.
 */
export function Minimap({
  graph,
  view,
  look,
  subscribe,
}: {
  graph: RefObject<GraphHandle | null>
  view: View
  look: Look
  subscribe: (draw: () => void) => () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<MiniFrame | null>(null)
  const dragging = useRef(false)
  const latest = useRef({ view, look })
  latest.current = { view, look }

  const draw = useCallback(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    if (el.width !== W * ratio) {
      el.width = W * ratio
      el.height = H * ratio
    }
    const { view: v, look: l } = latest.current
    const port = graph.current?.viewport() ?? null
    // while the reader drags, the frame is held, so the same pixel keeps meaning the same graph point
    const f = dragging.current && frame.current ? frame.current : miniFrame(v.nodes, W, H)
    frame.current = f
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, W, H)
    if (!f) return
    const at = (x = 0, y = 0) => [x * f.scale + f.ox, y * f.scale + f.oy] as const
    const byId = new Map(v.nodes.map((n) => [n.id, n]))
    ctx.lineWidth = 0.6
    for (const link of v.links) {
      const a = byId.get(endId(link.source))
      const b = byId.get(endId(link.target))
      if (!a || !b) continue
      ctx.strokeStyle = withAlpha(nodeColour(b, l), link.tree ? 0.7 : 0.18)
      ctx.beginPath()
      ctx.moveTo(...at(a.x, a.y))
      ctx.lineTo(...at(b.x, b.y))
      ctx.stroke()
    }
    for (const node of v.nodes) {
      ctx.fillStyle = nodeColour(node, l)
      ctx.beginPath()
      ctx.arc(...at(node.x, node.y), node.level === 'part' ? 1.3 : 2.6, 0, Math.PI * 2)
      ctx.fill()
    }
    const rect = port ? viewRect(f, port, W, H) : null
    if (rect) {
      ctx.strokeStyle = l.palette.foreground
      ctx.lineWidth = 1.2
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h)
    }
  }, [graph])

  useEffect(() => subscribe(draw), [subscribe, draw])
  useEffect(draw, [draw, view, look])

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
      className={cn(
        'absolute right-3 bottom-11 z-20 hidden rounded-xl p-1.5 md:block',
        GLASS_SURFACE,
      )}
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
