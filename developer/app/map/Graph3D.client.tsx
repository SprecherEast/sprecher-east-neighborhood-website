'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Vector3, type EventDispatcher, type PerspectiveCamera } from 'three'
import ForceGraph3D, { type ForceGraphMethods } from 'react-force-graph-3d'

import { configureForces, type ForceHost } from './forces'
import { PHYSICS, REST_TICKS, type GraphProps } from './graphTypes'
import { OPENING_TICKS } from './spec'
import {
  linkArrow,
  linkColour,
  linkParticles,
  PARTICLE_SPEED,
  particleColour,
  type LinkLookInput,
} from './linkLook'
import { cappedRatio } from './pixelRatio'
import { declutter3d } from './declutter3d'
import { cameraFor } from './fit3d'
import { nodeObject, restyle3d, restyleNode } from './three3d'
import type { ViewLink, ViewNode } from './view'

type Methods = ForceGraphMethods<ViewNode, ViewLink>

/** Room kept around what the camera frames, in CSS pixels, with room for the names: less on a narrow screen. */
const fitPadding = (width: number) => Math.min(56, Math.max(20, width * 0.05))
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
    configureForces(instance as unknown as ForceHost, props.layout)
    instance.renderer().setPixelRatio(cappedRatio(window.devicePixelRatio))
    setArmed(true)
    // the layout's shape is set once, from the first size
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // names follow the camera: re-placed (at most once a frame) whenever it or the layout moves
  const frame = useRef(0)
  const declutter = useCallback(() => {
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const camera = fg.current?.camera() as PerspectiveCamera | undefined
      const { data: d, width, height, look: l } = latest.current
      if (camera) declutter3d(d.nodes, camera, width, height, l.room?.())
    })
  }, [])
  // names are placed again once a camera flight lands; a pending one is dropped when the map goes away
  const landing = useRef(0)
  useEffect(() => () => window.clearTimeout(landing.current), [])
  useEffect(() => {
    const controls = fg.current?.controls() as EventDispatcher<{ change: object }> | undefined
    controls?.addEventListener('change', declutter)
    return () => {
      controls?.removeEventListener('change', declutter)
      cancelAnimationFrame(frame.current)
    }
  }, [armed, declutter])

  // the spheres are made once per node and theme; the focus and the selection restyle them in place
  const { palette, areas } = look
  const objectFor = useCallback(
    (node: ViewNode) => {
      // made with the moment's focus already applied: the library makes its objects a little later
      const object = nodeObject(node, { palette, areas })
      const now = latest.current
      restyleNode(node, object, now.look)
      return object
    },
    [palette, areas],
  )
  useEffect(() => {
    if (!armed) return
    restyle3d(data.nodes, look)
    declutter()
  }, [armed, data, look, declutter])

  useEffect(() => {
    graphRef.current = {
      fit: (ms, free, only) => {
        const g = fg.current
        const camera = g?.camera() as PerspectiveCamera | undefined
        const { data: d, width, height } = latest.current
        if (!g || !camera) return
        // the nodes fill the room nothing covers, with a margin all round for the names, and sit in its middle
        const target = (g.controls() as { target?: Vector3 }).target ?? new Vector3()
        const view = cameraFor(
          only ? d.nodes.filter(only) : d.nodes,
          camera.position.clone().sub(target),
          camera.fov,
          width / Math.max(1, height),
          {
            across: Math.max(0.3, 1 - (2 * fitPadding(width)) / width),
            up: Math.max(0.2, (free.h - 2 * fitPadding(width)) / height),
          },
          (free.y + free.h / 2 - height / 2) / (height / 2),
        )
        if (view) g.cameraPosition(view.position, view.lookAt, ms)
        // the camera's flight does not tell the controls: names are placed again once it lands
        window.clearTimeout(landing.current)
        landing.current = window.setTimeout(declutter, ms + 50)
      },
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
      viewport: () => null,
      toScreen: () => null,
      centerAt: () => undefined,
    }
    return () => {
      graphRef.current = null
    }
  }, [graphRef, declutter])

  const lookInput: LinkLookInput = {
    palette: look.palette,
    styles,
    focus: look.focus,
    particles,
    areas: look.areas,
    // three.js draws every line solid, so light, not flowing dashes, shows the way
    stripes: false,
  }
  const lit = (link: ViewLink) => look.focus?.links.has(link.key) ?? false
  return (
    <ForceGraph3D<ViewNode, ViewLink>
      ref={fg}
      graphData={armed ? data : EMPTY}
      width={props.width}
      height={props.height}
      // the 3D library parses this colour itself and does not know the keyword `transparent`
      backgroundColor="rgba(0,0,0,0)"
      showNavInfo={false}
      controlType="orbit"
      nodeId="id"
      nodeLabel={() => ''}
      nodeThreeObject={objectFor}
      linkColor={(link) => linkColour(link, lookInput)}
      linkOpacity={1}
      linkWidth={(link) => (lit(link) || link.tree ? 1.1 : 0)}
      linkCurvature={0.14}
      linkDirectionalParticles={(link) => linkParticles(link, lookInput)}
      linkDirectionalParticleSpeed={PARTICLE_SPEED}
      linkDirectionalParticleWidth={2.2}
      linkDirectionalParticleColor={(link) => particleColour(link, lookInput)}
      // in 3D the length is in scene units: a small cone, the size it has always been
      linkDirectionalArrowLength={(link) => (linkArrow(link, lookInput) > 0 ? 6 : 0)}
      linkDirectionalArrowRelPos={0.62}
      warmupTicks={motion ? OPENING_TICKS : OPENING_TICKS + REST_TICKS}
      cooldownTicks={motion ? REST_TICKS + 60 : 0}
      d3VelocityDecay={PHYSICS.velocityDecay}
      d3AlphaDecay={PHYSICS.alphaDecay}
      d3AlphaMin={PHYSICS.alphaMin}
      onEngineTick={declutter}
      onEngineStop={() => {
        declutter()
        latest.current.onSettled()
      }}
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
