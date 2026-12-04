'use client'

import React, { useEffect, useRef, useState } from 'react'
import ForceGraph2D, { type ForceGraphMethods } from 'react-force-graph-2d'

import { cameraHandle, MIN_ZOOM } from './graph2dHandle'
import { carryDescendants } from './carryDescendants'
import { configureForces, type ForceHost } from './forces'
import { PHYSICS, REST_TICKS, type GraphProps } from './graphTypes'
import { DRAG_ALPHA, DROP_ALPHA, OPENING_TICKS } from './spec'
import { AlphaClock } from './specForce'
import { togglePin } from './pins'
import { useStage2D } from './useStage2D'
import { drawArrowhead } from './arrows2d'
import { drawFlowingLink } from './flow2d'
import { linkArrow, linkFlows, linkColour, linkWidth, type LinkLookInput } from './linkLook'
import { Fade } from './fade'
import { drawFocusDots } from './focusDots2d'
import { drawLabels } from './labels2d'
import { drawGrounds, drawNode } from './paint2d'
import { capWindowPixelRatio } from './pixelRatio'
import { dashPattern } from './style'
import type { ViewLink, ViewNode } from './view'

type Methods = ForceGraphMethods<ViewNode, ViewLink>

const EMPTY = { nodes: [], links: [] }
/** How far past a part's edge the pointer still finds it, in CSS pixels: a mouse 5, a finger 14. */
const slop = () => (window.matchMedia?.('(pointer: coarse)').matches ? 14 : 5)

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

  const lookInput: LinkLookInput = {
    palette: look.palette,
    styles,
    focus: look.focus,
    particles,
    areas: look.areas,
  }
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
      nodeCanvasObject={(node, ctx, k) => {
        // nothing is drawn until the layout has settled, so no part shows stacked or on its way
        if (!stage.settled()) return
        const now = performance.now()
        drawNode(ctx, node, k, look, {
          now,
          animate: particles,
          lit: fade.current.strength(node.id),
          grow: entrance.scale(node.id, now),
        })
      }}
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
      onRenderFramePre={(ctx) => {
        // the first frame with places to draw: the layout was settled before it, and the opening can fly in
        stage.frame(data.nodes, performance.now())
        if (!stage.settled()) return
        fade.current.step(
          performance.now(),
          data.nodes.map((n) => n.id),
          look.focus,
          motion,
        )
        drawGrounds(ctx, data.nodes, look)
      }}
      onRenderFramePost={(ctx, k) => {
        if (!stage.settled()) return
        // a name appears once its part has grown
        const now = performance.now()
        const named = entrance.growing(now)
          ? data.nodes.filter((n) => entrance.scale(n.id, now) >= 1)
          : data.nodes
        drawLabels(ctx, named, k, look)
        // the dots run on top of the nodes and names, along the lit lines, leaving the flowing dashes as they are
        drawFocusDots(ctx, data.links, k, lookInput, performance.now())
      }}
      linkColor={(link) => linkColour(link, lookInput)}
      linkWidth={(link) => linkWidth(link, look.focus)}
      linkLineDash={(link) => dashPattern(styles.layers[link.layer]?.dash ?? 'solid')}
      // a lit dashed line flows toward its target while the reader is active (`linkFlows`)
      // an arrowhead is drawn after its line, sized on screen (`drawArrowhead`)
      linkCanvasObjectMode={(link) =>
        linkFlows(link, lookInput)
          ? 'replace'
          : linkArrow(link, lookInput) > 0
            ? 'after'
            : undefined
      }
      linkCanvasObject={(link, ctx, k) =>
        linkFlows(link, lookInput)
          ? drawFlowingLink(ctx, link, k, lookInput, performance.now())
          : drawArrowhead(ctx, link, k, lookInput)
      }
      // frames keep coming while anything moves (dashes, dots, rings, the pulse); the idling pauses the drawing once
      // the reader is still
      autoPauseRedraw={!particles}
      // the drill-down's own lines run straight, the relationships curve
      linkCurvature={(link) => (link.tree ? 0 : 0.2)}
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
