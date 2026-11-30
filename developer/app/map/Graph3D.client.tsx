'use client'

import React, { useEffect, useRef, useState } from 'react'
import ForceGraph3D, { type ForceGraphMethods } from 'react-force-graph-3d'

import { configureForces, type ForceHost } from './forces'
import { COOLDOWN_TICKS, WARMUP_TICKS, type GraphProps } from './graphTypes'
import {
  linkArrow,
  linkColour,
  linkParticles,
  PARTICLE_SPEED,
  particleColour,
  type LinkLookInput,
} from './linkLook'
import { cappedRatio } from './pixelRatio'
import { nodeObject } from './three3d'
import type { ViewLink, ViewNode } from './view'

type Methods = ForceGraphMethods<ViewNode, ViewLink>

/** How far the camera stands from a part in focus. */
const FOCUS_DISTANCE = 140
const EMPTY = { nodes: [], links: [] }

/**
 * The map in real 3D, drawn by react-force-graph-3d (three.js, loaded only when the reader picks 3D): orbit by
 * dragging the background, drag a node to pull its links, and the layout settles again when it is let go.
 */
export default function Graph3D(props: GraphProps) {
  const { data, look, styles, particles, motion, graphRef } = props
  const fg = useRef<Methods | undefined>(undefined)
  const latest = useRef(props)
  latest.current = props
  const [armed, setArmed] = useState(false)

  useEffect(() => {
    const instance = fg.current
    if (!instance) return
    configureForces(instance as unknown as ForceHost, 3)
    instance.renderer().setPixelRatio(cappedRatio(window.devicePixelRatio))
    setArmed(true)
  }, [])

  useEffect(() => {
    graphRef.current = {
      focusOn: (node, ms) => {
        const { x = 0, y = 0, z = 0 } = node
        const away = Math.hypot(x, y, z) || 1
        const ratio = 1 + FOCUS_DISTANCE / away
        fg.current?.cameraPosition({ x: x * ratio, y: y * ratio, z: z * ratio }, { x, y, z }, ms)
      },
      fit: (ms, only) => fg.current?.zoomToFit(ms, 48, only),
      zoomBy: (factor, ms) => {
        const camera = fg.current?.camera()
        if (!camera) return
        const { x, y, z } = camera.position
        fg.current?.cameraPosition({ x: x / factor, y: y / factor, z: z / factor }, undefined, ms)
      },
      panBy: () => undefined,
      pause: () => fg.current?.pauseAnimation(),
      resume: () => fg.current?.resumeAnimation(),
      unpinAll: () => {
        for (const node of latest.current.data.nodes) node.fx = node.fy = node.fz = undefined
        fg.current?.d3ReheatSimulation()
      },
    }
    return () => {
      graphRef.current = null
    }
  }, [graphRef])

  const lookInput: LinkLookInput = { palette: look.palette, styles, focus: look.focus, particles }
  const lit = (link: ViewLink) => look.focus?.links.has(link.key) ?? false
  return (
    <ForceGraph3D<ViewNode, ViewLink>
      ref={fg}
      graphData={armed ? data : EMPTY}
      width={props.width}
      height={props.height}
      backgroundColor="rgba(0,0,0,0)"
      showNavInfo={false}
      controlType="orbit"
      nodeId="id"
      nodeLabel={() => ''}
      nodeThreeObject={(node) => nodeObject(node, look)}
      linkColor={(link) => linkColour(link, lookInput)}
      linkOpacity={1}
      linkWidth={(link) => (lit(link) ? 1.1 : 0)}
      linkCurvature={0.14}
      linkDirectionalParticles={(link) => linkParticles(link, lookInput)}
      linkDirectionalParticleSpeed={PARTICLE_SPEED}
      linkDirectionalParticleWidth={2.2}
      linkDirectionalParticleColor={(link) => particleColour(link, lookInput)}
      linkDirectionalArrowLength={(link) => linkArrow(link, lookInput)}
      linkDirectionalArrowRelPos={0.62}
      warmupTicks={motion ? WARMUP_TICKS : WARMUP_TICKS + COOLDOWN_TICKS}
      cooldownTicks={motion ? COOLDOWN_TICKS : 0}
      d3VelocityDecay={0.32}
      onEngineStop={() => latest.current.onSettled()}
      onNodeClick={(node) => latest.current.onNodeClick(node)}
      onNodeHover={(node) => latest.current.onHover(node)}
      onBackgroundClick={() => latest.current.onBackgroundClick()}
      onNodeDragEnd={(node) => {
        const keep = latest.current.keepDropped
        node.fx = keep ? node.x : undefined
        node.fy = keep ? node.y : undefined
        node.fz = keep ? node.z : undefined
        latest.current.onDrop(node, keep)
      }}
    />
  )
}
