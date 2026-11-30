'use client'

import React, { useEffect, useImperativeHandle, useRef, useState } from 'react'

import { cn } from '@/platform/lib/cn'

import type { Insets } from './camera'
import { GLASS_SURFACE as GLASS } from '@/platform/ui/glassSurface'
import { connections } from './links'
import { MapEngine, type EngineEvents, type EngineInputs } from './engine'
import { readPagePalette, type Palette } from './palette'
import { pixelRatio } from './quiet'

export type MapViewHandle = {
  fit: () => void
  zoomBy: (factor: number) => void
  panBy: (dx: number, dy: number) => void
  pin: (node: number) => void
  unpin: (node: number) => void
  unpinAll: () => void
  flyToNode: (node: number) => void
  /** Of the linked nodes, the one lying most nearly the way an arrow key points from `from`, or -1 */
  neighbourInDirection: (from: number, linked: number[], dx: number, dy: number) => number
}

export type MapViewProps = {
  inputs: Omit<EngineInputs, 'palette'>
  /** The space the panels cover, so the map is framed in what is left */
  insets: Insets
  events: Omit<EngineEvents, 'onReady' | 'onHover'>
  /** Receives what the map is currently showing, for the pin count */
  onReady: () => void
  ref: React.Ref<MapViewHandle>
  className?: string
}

type Hover = { node: number; x: number; y: number } | null

/** The canvas, its engine, the overview map and the hover tooltip. The theme's colours are read again when the theme changes. */
export function MapView({ inputs, insets, events, onReady, ref, className }: MapViewProps) {
  const wrapper = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const overview = useRef<HTMLCanvasElement>(null)
  const engine = useRef<MapEngine | null>(null)
  const [palette, setPalette] = useState<Palette | null>(null)
  const [hover, setHover] = useState<Hover>(null)
  // The latest events and callbacks, so the engine made once never calls a stale one
  const latest = useRef({ events, onReady })
  latest.current = { events, onReady }

  useEffect(() => {
    const read = () => setPalette(readPagePalette())
    read()
    const watcher = new MutationObserver(read)
    watcher.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class'],
    })
    return () => watcher.disconnect()
  }, [])

  useEffect(() => {
    const el = canvas.current
    const box0 = wrapper.current
    if (!el || !box0) return
    const made = new MapEngine(el, {
      onSelect: (n) => latest.current.events.onSelect(n),
      onToggleCollapse: (n) => latest.current.events.onToggleCollapse(n),
      onPinnedChange: (p) => latest.current.events.onPinnedChange(p),
      onHover: (node, x, y) => setHover(node >= 0 ? { node, x, y } : null),
      onReady: () => latest.current.onReady(),
    })
    engine.current = made
    made.minimap = overview.current
    const fitToBox = () => {
      const box = box0.getBoundingClientRect()
      made.resize(box.width, box.height, pixelRatio(window.devicePixelRatio))
    }
    const observer = new ResizeObserver(fitToBox)
    observer.observe(box0)
    fitToBox()
    return () => {
      observer.disconnect()
      made.destroy()
      engine.current = null
    }
  }, [])

  // a selection puts the camera in motion, so the part leaves the pointer: its tooltip goes
  useEffect(() => setHover(null), [inputs.selected])

  // the panels' room first, so the first layout is shaped to the free area
  useEffect(() => {
    if (!engine.current) return
    engine.current.rig.insets = insets
    engine.current.redraw()
  }, [insets])

  useEffect(() => {
    if (palette && engine.current) engine.current.setInputs({ ...inputs, palette })
  }, [inputs, palette])

  useImperativeHandle(
    ref,
    () => ({
      fit: () => engine.current?.rig.fit(true),
      zoomBy: (f) => engine.current?.rig.zoomBy(f),
      panBy: (dx, dy) => engine.current?.rig.panBy(dx, dy),
      pin: (n) => engine.current?.pin(n),
      unpin: (n) => engine.current?.unpin(n),
      unpinAll: () => engine.current?.unpinAll(),
      flyToNode: (n) => engine.current?.flyToNode(n),
      neighbourInDirection: (from, linked, dx, dy) =>
        engine.current?.neighbourInDirection(from, linked, dx, dy) ?? -1,
    }),
    [],
  )

  const jump = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.buttons === 0 && e.type === 'pointermove') return
    const rect = e.currentTarget.getBoundingClientRect()
    const world = engine.current?.minimapToWorld(e.clientX - rect.left, e.clientY - rect.top)
    if (world) engine.current?.rig.centerOn(world)
  }

  // the details panel says the same as the tooltip, so a selected part has none
  const node = hover && hover.node !== inputs.selected ? inputs.model.nodes[hover.node] : null
  const links = hover ? connections(inputs.model, hover.node) : null
  return (
    <div ref={wrapper} className={cn('absolute inset-0', className)}>
      <canvas ref={canvas} aria-hidden="true" className="block size-full touch-none" />
      {/* the overview of the whole map, with the view outlined; a press or drag on it moves the view */}
      <canvas
        ref={overview}
        aria-hidden="true"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          jump(e)
        }}
        onPointerMove={jump}
        className={cn(
          'absolute right-3 bottom-11 z-20 hidden h-32 w-48 touch-none rounded-2xl md:block',
          GLASS,
        )}
      />
      {node && hover ? (
        <div
          role="presentation"
          style={{
            left: Math.min(
              hover.x + 14,
              (typeof window === 'undefined' ? 0 : window.innerWidth) - 280,
            ),
            top: hover.y + 14,
          }}
          className={cn(
            'pointer-events-none fixed z-40 w-64 rounded-xl px-3.5 py-2.5 motion-safe:animate-[map-tooltip-in_150ms_ease-out]',
            GLASS,
          )}
        >
          <p className="text-xs text-muted-foreground capitalize">{node.type.replace(/-/g, ' ')}</p>
          <p className="text-sm font-semibold break-words">{node.name}</p>
          {node.summary ? (
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{node.summary}</p>
          ) : null}
          {links ? (
            <p className="mt-2 flex gap-3 text-xs tabular-nums">
              <span>
                <span aria-hidden="true">→ </span>uses {links.uses.length}
              </span>
              <span>
                <span aria-hidden="true">← </span>used by {links.usedBy.length}
              </span>
              {inputs.collapsed.has(hover.node) ? (
                <span className="text-muted-foreground">
                  {inputs.descendants[hover.node]} inside
                </span>
              ) : null}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
