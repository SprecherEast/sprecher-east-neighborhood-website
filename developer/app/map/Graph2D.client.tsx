'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import ForceGraph2D, { type ForceGraphMethods } from 'react-force-graph-2d'

import { cameraHandle, MIN_ZOOM } from './graph2dHandle'
import { carryDescendants } from './carryDescendants'
import { configureForces, type ForceHost } from './forces'
import { PHYSICS, REST_TICKS, type GraphProps } from './graphTypes'
import { DRAG_ALPHA, DROP_ALPHA, OPENING_TICKS } from './spec'
import { AlphaClock } from './specForce'
import { togglePin } from './pins'
import { useStage2D } from './useStage2D'
import { drawLine, type LineInput } from './flow2d'
import { bendOf, controlPoint } from './lineSpec'
import { Fade } from './fade'
import { drawGrid, worldOf } from './gridSpec'
import type { Rect } from './fitView'
import type { Bounds } from './labelPlace'
import { degreeOf, drawLabels, parentsOf } from './labels2d'
import { cullLayerBadges, drawRank } from './nodeSpec'
import { drawNode } from './paint2d'
import { capWindowPixelRatio } from './pixelRatio'
import type { ViewLink, ViewNode } from './view'
import { layerMarks } from './paintLayers'

type Methods = ForceGraphMethods<ViewNode, ViewLink>

const EMPTY = { nodes: [], links: [] }
/** How far past a part's edge the pointer still finds it, in CSS pixels: a mouse 5, a finger 14. */
const slop = () => (window.matchMedia?.('(pointer: coarse)').matches ? 14 : 5)

/** The free room on screen (`Look.room`) in graph units, for the names to stay inside; none before the graph is made. */
function worldRoom(g: Methods | undefined, room: Rect | undefined): Bounds | undefined {
  if (!g || !room || room.w <= 0 || room.h <= 0) return undefined
  const a = g.screen2GraphCoords(room.x, room.y)
  const b = g.screen2GraphCoords(room.x + room.w, room.y + room.h)
  return { x0: a.x, y0: a.y, x1: b.x, y1: b.y }
}

/** The flat map, drawn by react-force-graph-2d on one canvas: glossy spheres, quiet curved lines, names that never pile up. */
export default function Graph2D(props: GraphProps) {
  const { data, look, styles, particles, motion, graphRef } = props
  const fg = useRef<Methods | undefined>(undefined)
  const latest = useRef(props)
  latest.current = props
  // how lit each node is, easing toward the focus a few frames at a time
  const fade = useRef(new Fade())
  // the parts growing in, the camera's fly-in (`useStage2D`)
  const stage = useStage2D(fg, () => latest.current.data.nodes, motion, MIN_ZOOM)
  const { entrance } = stage
  // the layout's alpha, which the drags, drops and pins raise
  const clock = useRef(new AlphaClock())
  const stageNow = useRef(stage)
  stageNow.current = stage

  // the graph library reads the screen's pixel ratio itself when it makes its canvas: capped at two first, and
  // the graph is made only after, so it never mixes the two ratios
  const [capped, setCapped] = useState(false)
  useEffect(() => {
    const undo = capWindowPixelRatio(window)
    setCapped(true)
    return undo
  }, [])

  // the forces are set before the first nodes arrive, so the warm-up already uses them
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!capped || !fg.current) return
    configureForces(fg.current as unknown as ForceHost, props.layout, clock.current)
    if (armed) {
      clock.current.reheat(DRAG_ALPHA)
      fg.current.d3ReheatSimulation()
    }
    setArmed(true)
    // the layout's shape is set from the size it had when made, or the layout changed; a later resize keeps the
    // layout the reader knows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capped, props.layout])

  useEffect(() => {
    graphRef.current = cameraHandle(fg, latest, stageNow, clock)
    return () => {
      graphRef.current = null
    }
  }, [graphRef])

  // how many lines touch each node, which ranks its name
  const degree = useMemo(() => degreeOf(data.links), [data.links])
  // where each node's parent in the drill-down is, for setting a name along its line
  const parentOf = useMemo(() => parentsOf(data.nodes, data.links), [data.nodes, data.links])
  // what every line needs, made once a frame (`onRenderFramePre`), not once a line
  const lineInput = useRef<{ input: LineInput; now: number } | null>(null)
  if (!capped) return null
  return (
    <ForceGraph2D<ViewNode, ViewLink>
      ref={fg}
      graphData={armed ? data : EMPTY}
      width={props.width}
      height={props.height}
      backgroundColor="transparent"
      nodeId="id"
      nodeLabel={() => ''}
      nodeVal={(node) => node.radius}
      // the nodes are drawn together after the lines, in the agreed order (`onRenderFramePost`)
      nodeCanvasObject={() => undefined}
      // a line shows once both its ends have begun to grow
      linkVisibility={(link) => {
        if (!stage.settled()) return false
        const now = performance.now()
        const [a, b] = [link.source, link.target]
        return (
          typeof a === 'string' ||
          typeof b === 'string' ||
          (entrance.scale(a.id, now) > 0 && entrance.scale(b.id, now) > 0)
        )
      }}
      nodePointerAreaPaint={(node, colour, ctx) => {
        // a part is found within 5 px of its edge for a mouse, 14 px for a finger
        // only a part that has grown to a third shows to the pointer
        if (entrance.scale(node.id, performance.now()) < 0.3) return
        const k = fg.current?.zoom() ?? 1
        ctx.fillStyle = colour
        ctx.beginPath()
        ctx.arc(node.x ?? 0, node.y ?? 0, node.radius + slop() / k, 0, Math.PI * 2)
        ctx.fill()
      }}
      onRenderFramePre={(ctx, k) => {
        // the first frame with places to draw: the layout was settled before it, and the opening can fly in
        stage.frame(data.nodes, performance.now())
        if (!stage.settled()) return
        fade.current.step(
          data.nodes.map((n) => n.id),
          look.focus,
          motion,
        )
        const now = performance.now()
        lineInput.current = {
          now,
          input: {
            look,
            styles,
            animate: particles,
            dim: (id) => fade.current.strength(id),
            ap: (id) => entrance.appearance(id, now),
          },
        }
        drawGrid(ctx, k, worldOf(ctx), look.palette)
      }}
      onRenderFramePost={(ctx, k) => {
        if (!stage.settled()) return
        const now = performance.now()
        const ap = (id: string) => entrance.appearance(id, now)
        // tables and endpoints first, then parts, areas, domains and the centre
        const marks = layerMarks(data.links as ViewLink[], k)
        cullLayerBadges(data.nodes, k, marks)
        for (const node of [...data.nodes].sort((x, y) => drawRank(x) - drawRank(y)))
          drawNode(ctx, node, k, look, {
            now,
            animate: particles,
            dim: fade.current.strength(node.id),
            ap: ap(node.id),
            grow: entrance.scale(node.id, now),
          })
        drawLabels(ctx, data.nodes, k, look, {
          dim: (id) => fade.current.strength(id),
          ap,
          degree,
          parentOf,
          obstacles: marks,
          room: worldRoom(fg.current, look.room?.()),
        })
      }}
      // every line is drawn to the agreed spec, curved by its own bend (`drawLine`)
      linkCanvasObjectMode={() => 'replace'}
      linkCanvasObject={(link, ctx, k) => {
        const frame = lineInput.current
        if (frame) drawLine(ctx, link, k, frame.input, frame.now)
      }}
      // frames keep coming while anything moves (dashes, dots, rings, the pulse); the idling pauses the drawing once
      // the reader is still
      autoPauseRedraw={!particles}
      // the opening settles before its first frame; a later change runs on in view
      // the opening runs `OPENING_TICKS` before the first draw; with reduced motion, on to rest
      warmupTicks={
        stage.opened() && motion ? 0 : motion ? OPENING_TICKS : OPENING_TICKS + REST_TICKS
      }
      cooldownTicks={motion ? REST_TICKS + 60 : 0}
      d3VelocityDecay={PHYSICS.velocityDecay}
      d3AlphaDecay={PHYSICS.alphaDecay}
      d3AlphaMin={PHYSICS.alphaMin}
      minZoom={0.06}
      maxZoom={5}
      onEngineStop={() => {
        stage.markSettled()
        latest.current.onSettled()
        latest.current.onViewChange?.()
      }}
      onEngineTick={() => {
        // the opening's ticks ran before this one: with motion the places are in and the map is drawn from here, running
        // on from alpha 0.25 in view; with reduced motion nothing is drawn until the layout rests (`onEngineStop`)
        if (motion) stage.markSettled()
        latest.current.onViewChange?.()
        latest.current.onTick?.()
      }}
      onZoom={() => latest.current.onViewChange?.()}
      onNodeClick={(node) => latest.current.onNodeClick(node)}
      // a right-click pins a part where it is, or lets a pinned one go
      onNodeRightClick={(node, event) => {
        event.preventDefault()
        const pinned = togglePin(node)
        // the centre has no pin: no pin, no notice, no restart
        if (pinned === null) return
        latest.current.onPinToggle?.(node, pinned)
        clock.current.reheat(DRAG_ALPHA)
        fg.current?.d3ReheatSimulation()
        latest.current.onDrop(node, true)
      }}
      onNodeHover={(node) => latest.current.onHover(node)}
      onBackgroundClick={() => latest.current.onBackgroundClick()}
      // A layer line can be picked for its details, along the curve it is drawn on
      onLinkClick={(link) => latest.current.onLinkClick?.(link)}
      linkPointerAreaPaint={(link, colour, ctx, k) => {
        const [a, b] = [link.source, link.target]
        if (typeof a === 'string' || typeof b === 'string' || !link.edges) return
        const from = { x: a.x ?? 0, y: a.y ?? 0 }
        const to = { x: b.x ?? 0, y: b.y ?? 0 }
        const c = controlPoint(from, to, bendOf({ tree: link.tree }))
        ctx.strokeStyle = colour
        ctx.lineWidth = 10 / k
        ctx.beginPath()
        ctx.moveTo(from.x, from.y)
        ctx.quadraticCurveTo(c.x, c.y, to.x, to.y)
        ctx.stroke()
      }}
      // a part dragged brings every part under it that is not pinned along, 0.92 of the same step
      onNodeDrag={(node, step) => {
        clock.current.hold(true)
        carryDescendants(node, latest.current.data.nodes, step)
      }}
      onNodeDragEnd={(node) => {
        clock.current.hold(false)
        clock.current.reheat(DROP_ALPHA)
        fg.current?.d3ReheatSimulation()
        const keep = latest.current.keepDropped
        node.fx = keep ? node.x : undefined
        node.fy = keep ? node.y : undefined
        latest.current.onDrop(node, keep)
      }}
    />
  )
}
