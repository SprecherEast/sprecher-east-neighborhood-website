'use client'

import React, { useEffect, useRef, useState } from 'react'
import ForceGraph2D, { type ForceGraphMethods } from 'react-force-graph-2d'

import { configureForces, type ForceHost } from './forces'
import { COOLDOWN_TICKS, WARMUP_TICKS, type GraphProps } from './graphTypes'
import { drawArrowhead } from './arrows2d'
import { drawFlowingLink } from './flow2d'
import { linkArrow, linkFlows, linkColour, linkWidth, type LinkLookInput } from './linkLook'
import { Fade } from './fade'
import { drawFocusDots } from './focusDots2d'
import { fitView } from './fitView'
import { spokeNamed } from './labelGeometry'
import { labelRequired } from './labelPlan'
import { drawLabels } from './labels2d'
import { drawGrounds, drawNode, labelWidthPx } from './paint2d'
import { capWindowPixelRatio } from './pixelRatio'
import { dashPattern } from './style'
import type { ViewLink, ViewNode } from './view'

type Methods = ForceGraphMethods<ViewNode, ViewLink>

/** How close the camera comes to a part in focus, to the whole map, and how far out it may go. */
const FOCUS_ZOOM = 2.6
const OVERVIEW_ZOOM = 1.3
// low enough for the mind map's rings to fit a phone
const MIN_ZOOM = 0.06
const EMPTY = { nodes: [], links: [] }

/** The flat map, drawn by react-force-graph-2d on one canvas: glossy spheres, quiet curved lines, names that never pile up. */
export default function Graph2D(props: GraphProps) {
  const { data, look, styles, particles, motion, graphRef } = props
  const fg = useRef<Methods | undefined>(undefined)
  const latest = useRef(props)
  latest.current = props
  // how lit each node is, easing toward the focus a few frames at a time
  const fade = useRef(new Fade())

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
    configureForces(
      fg.current as unknown as ForceHost,
      2,
      props.height / Math.max(1, props.width),
      props.layout,
    )
    if (armed) fg.current.d3ReheatSimulation()
    setArmed(true)
    // the layout's shape is set from the size it had when made, or the layout changed; a later resize keeps the
    // layout the reader knows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capped, props.layout])

  useEffect(() => {
    graphRef.current = {
      fit: (ms, free, only, close) => {
        const { data: d, look: l, width, height } = latest.current
        const nodes = only ? d.nodes.filter(only) : d.nodes
        const view = fitView(
          nodes.map((n) => ({
            x: n.x,
            y: n.y,
            radius: n.radius,
            // room for every forced name and every area's, so none is cut by an edge
            labelPx:
              labelRequired(n, l.focus, l.selected) || n.level === 'cluster' || n.level === 'module'
                ? labelWidthPx(n, l.palette)
                : 0,
            radial: spokeNamed(n, d.nodes, l.radial === true, l.narrow === true),
          })),
          free,
          width,
          height,
          { minZoom: MIN_ZOOM, maxZoom: close ? FOCUS_ZOOM : OVERVIEW_ZOOM },
        )
        if (!view) return
        fg.current?.centerAt(view.x, view.y, ms)
        fg.current?.zoom(view.k, ms)
      },
      zoomBy: (factor, ms) => fg.current?.zoom(fg.current.zoom() * factor, ms),
      panBy: (dx, dy, ms) => {
        const at = fg.current?.centerAt()
        const k = fg.current?.zoom() ?? 1
        if (at) fg.current?.centerAt(at.x - dx / k, at.y - dy / k, ms)
      },
      pause: () => fg.current?.pauseAnimation(),
      resume: () => fg.current?.resumeAnimation(),
      unpinAll: () => {
        for (const node of latest.current.data.nodes) node.fx = node.fy = undefined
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
      nodeCanvasObject={(node, ctx, k) =>
        drawNode(ctx, node, k, look, {
          now: performance.now(),
          animate: particles,
          lit: fade.current.strength(node.id),
        })
      }
      nodePointerAreaPaint={(node, colour, ctx) => {
        // at least a 22 px radius on screen, so a finger finds even a small part (44 px across)
        const k = fg.current?.zoom() ?? 1
        ctx.fillStyle = colour
        ctx.beginPath()
        ctx.arc(node.x ?? 0, node.y ?? 0, Math.max(node.radius + 2, 22 / k), 0, Math.PI * 2)
        ctx.fill()
      }}
      onRenderFramePre={(ctx) => {
        fade.current.step(
          performance.now(),
          data.nodes.map((n) => n.id),
          look.focus,
          motion,
        )
        drawGrounds(ctx, data.nodes, look)
      }}
      onRenderFramePost={(ctx, k) => {
        drawLabels(ctx, data.nodes, k, look)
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
      warmupTicks={motion ? WARMUP_TICKS : WARMUP_TICKS + COOLDOWN_TICKS}
      cooldownTicks={motion ? COOLDOWN_TICKS : 0}
      d3VelocityDecay={0.32}
      minZoom={MIN_ZOOM}
      maxZoom={8}
      onEngineStop={() => {
        latest.current.onSettled()
        latest.current.onViewChange?.()
      }}
      onEngineTick={() => latest.current.onViewChange?.()}
      onZoom={() => latest.current.onViewChange?.()}
      onNodeClick={(node) => latest.current.onNodeClick(node)}
      onNodeHover={(node) => latest.current.onHover(node)}
      onBackgroundClick={() => latest.current.onBackgroundClick()}
      onNodeDragEnd={(node) => {
        const keep = latest.current.keepDropped
        node.fx = keep ? node.x : undefined
        node.fy = keep ? node.y : undefined
        latest.current.onDrop(node, keep)
      }}
    />
  )
}
