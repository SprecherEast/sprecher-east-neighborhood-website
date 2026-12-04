'use client'

import dynamic from 'next/dynamic'
import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'

import type { Focus } from './focus'
import type { GraphHandle, GraphProps } from './graphTypes'
import { HoverCard } from './HoverCard'
import type { MapModel } from './model'
import { freeRoomNow } from './roomNow'
import { HoverGate } from './hoverGate'
import { Minimap } from './Minimap.client'
import type { Palette } from './palette'
import type { Styles } from './style'
import { useReaderMoves } from './useReaderMoves'
import { usePinToast } from './PinToast.client'
import { useWheelZoom } from './useWheelZoom'
import { useCamera } from './useCamera'
import { useIdle } from './useIdle'
import { useWatchers } from './useWatchers'
import type { Dimension } from './useMapState'
import { carryPositions } from './carry'
import { ClickTracker } from './clickTracker'
import { pinnedCount } from './pins'
import type { View, ViewNode } from './view'

// The graph needs the browser (a canvas, the window), so it is drawn on the client only; the 3D one, with
// three.js, is fetched only when the reader picks 3D
const Graph2D = dynamic(() => import('./Graph2D.client'), { ssr: false })
const Graph3D = dynamic(() => import('./Graph3D.client'), { ssr: false })

/** Below this drawing width, in CSS pixels, the areas' names run along their spokes (`spokeNamed`). */
const NARROW_PX = 600

export type MapViewHandle = {
  fit: () => void
  /** Frames one node (a view node id) with its neighbours */
  center: (id: string) => void
  zoomBy: (factor: number) => void
  panBy: (dx: number, dy: number) => void
  unpinAll: () => void
}

export type Insets = { top: number; right: number; bottom: number; left: number }

export type MapViewProps = {
  model: MapModel
  /** The theme's colours, and the areas' colours spread from them */
  palette: Palette | null
  areas: readonly string[]
  view: View
  dimension: Dimension
  layout: 'organic' | 'mind'
  styles: Styles
  focus: Focus | null
  /** What the camera frames: the selection and its neighbours, whatever is hovered */
  framing: Focus | null
  selectedId: string | null
  /** The node under the pointer on the map or in a panel list, when it is drawn */
  hoveredId: string | null
  /** How far the map is opened, as one key (`useCamera`) */
  drill: string
  motion: boolean
  keepDropped: boolean
  /** The room the panels keep at each edge: the map is drawn in what is left */
  insets: Insets
  /** Changes with the room the panels leave, even when the drawing keeps its size (`useFraming`) */
  roomKey: string
  onNodeClick: (node: ViewNode) => void
  /** A node clicked twice: a group opens or closes; the camera zooms to a part or the centre */
  onNodeDoubleClick: (node: ViewNode) => void
  onBackgroundClick: () => void
  onHover: (id: string | null) => void
  /** How many nodes are pinned where they were dropped */
  onPinnedCount: (count: number) => void
  onReady: () => void
  ref: React.Ref<MapViewHandle>
}

/** The drawing surface: the 2D or 3D graph sized to the room the panels leave, its camera, its idling and its tooltip. */
export function MapView(props: MapViewProps) {
  const { view, focus, framing, motion, insets, ref } = props
  const box = useRef<HTMLDivElement>(null)
  const graph = useRef<GraphHandle | null>(null)
  const { palette, areas } = props
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [hover, setHover] = useState<{ node: ViewNode; x: number; y: number } | null>(null)
  // the minimap redraws when the camera or the layout moves
  const { subscribe, notify } = useWatchers()
  // only a mouse hovers, and not until it moves after a click (`hoverGate.ts`)
  const gate = useRef(new HoverGate())
  // the graph library reports single clicks only: two close together make a double-click
  const clicks = useRef(new ClickTracker())

  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const rect = el.getBoundingClientRect()
      setSize({ width: Math.round(rect.width), height: Math.round(rect.height) })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    measure()
    return () => observer.disconnect()
  }, [])

  // positions carry over from what was drawn before, so the map changes in place instead of starting again
  const drawn = useRef(new Map<string, ViewNode>())
  const data = useMemo(() => {
    carryPositions(drawn.current, view.nodes, view.links)
    drawn.current = new Map(view.nodes.map((n) => [n.id, n]))
    return view
  }, [view])

  const pinToast = usePinToast()
  const idle = useIdle(graph, box, motion)
  const camera = useCamera({
    graph,
    view: data,
    selectedId: props.selectedId,
    focus: framing,
    drill: props.drill,
    roomKey: props.roomKey,
    motion,
    wake: idle.wake,
    freeRoom: () => freeRoomNow(box.current),
  })
  const { onReaderMove } = camera
  // the reader's own pan or zoom ends the camera's flight, and its following of the part in focus
  useWheelZoom(box, graph)
  useReaderMoves(
    box,
    useCallback(() => {
      onReaderMove()
      graph.current?.stop?.()
    }, [onReaderMove]),
  )
  const { wake, onMoving } = idle
  useEffect(() => {
    onMoving()
    wake()
  }, [data, props.dimension, onMoving, wake])
  useEffect(() => wake(), [focus, palette, wake])
  const { reframe, onResize } = camera
  useEffect(() => {
    if (size.width > 0) onResize()
  }, [size, onResize])
  // the view or the layout changed: the camera frames the new one once it has spread
  const shownIn = useRef(`${props.dimension}|${props.layout}`)
  useEffect(() => {
    const now = `${props.dimension}|${props.layout}`
    if (shownIn.current === now) return
    shownIn.current = now
    reframe()
  }, [props.dimension, props.layout, reframe])

  const onPinnedCount = useRef(props.onPinnedCount)
  onPinnedCount.current = props.onPinnedCount
  const { fitAll, center, zoomBy, panBy } = camera
  useImperativeHandle(
    ref,
    () => ({
      fit: fitAll,
      center,
      // a key or button pan or zoom is the reader's move: following stops
      zoomBy: (f) => zoomBy(f, motion ? 300 : 0),
      panBy: (dx, dy) => panBy(dx, dy, motion ? 200 : 0),
      unpinAll: () => {
        graph.current?.unpinAll()
        onPinnedCount.current(0)
      },
    }),
    [fitAll, center, zoomBy, panBy, motion],
  )

  // the "Mapping…" note goes once the first layout has spread and been framed
  const drawing = palette !== null && size.width > 0
  const onReady = useRef(props.onReady)
  onReady.current = props.onReady
  useEffect(() => {
    if (!drawing) return
    const t = window.setTimeout(() => onReady.current(), 600)
    return () => window.clearTimeout(t)
  }, [drawing])
  const look = useMemo(
    () =>
      palette
        ? {
            palette,
            areas,
            focus,
            selected: props.selectedId,
            hovered: props.hoveredId,
            room: () => freeRoomNow(box.current),
            radial: props.layout === 'mind',
            narrow: size.width > 0 && size.width < NARROW_PX,
          }
        : null,
    [palette, areas, focus, props.selectedId, props.hoveredId, props.layout, size.width],
  )
  const graphProps: GraphProps | null = look
    ? {
        data,
        width: size.width,
        height: size.height,
        look,
        styles: props.styles,
        particles: idle.particles,
        motion,
        keepDropped: props.keepDropped,
        layout: props.layout,
        onViewChange: notify,
        onTick: camera.onTick,
        onNodeClick: (node) => {
          gate.current.clicked()
          setHover(null)
          props.onHover(null)
          if (!clicks.current.click(node.id, Date.now())) return props.onNodeClick(node)
          // a double-click: a group opens or closes; a part or the centre is zoomed to
          props.onNodeDoubleClick(node)
          if (node.part >= 0 || node.level === 'root') camera.zoomTo(node.id)
        },
        onBackgroundClick: () => {
          gate.current.clicked()
          if (clicks.current.click(null, Date.now())) return camera.fitAll()
          props.onBackgroundClick()
        },
        onHover: (node) => {
          const allowed = node !== null && gate.current.allows()
          setHover(allowed ? { node, ...gate.current.where() } : null)
          props.onHover(allowed ? node.id : null)
        },
        onSettled: () => {
          idle.onSettled()
          camera.onSettled()
        },
        onPinToggle: (node, pinned) => pinToast.announce(node.label, pinned),
        onDrop: () => {
          props.onPinnedCount(pinnedCount(data.nodes))
          // the pin dot is drawn on the next frame
          wake()
        },
        graphRef: graph,
      }
    : null

  return (
    <>
      <div
        ref={box}
        aria-hidden="true"
        style={insets}
        className="map-drawing absolute touch-none"
        onPointerMove={(e) => gate.current.pointer(e.pointerType, e.clientX, e.clientY)}
        onPointerDown={(e) => gate.current.pointer(e.pointerType, e.clientX, e.clientY)}
        // the library reports no hover once the pointer leaves the drawing for a panel: the hover goes with it
        onPointerLeave={() => {
          setHover(null)
          props.onHover(null)
        }}
      >
        {graphProps && drawing ? (
          props.dimension === '3d' ? (
            <Graph3D {...graphProps} />
          ) : (
            <Graph2D {...graphProps} />
          )
        ) : null}
        {look && props.dimension === '2d' ? (
          <Minimap graph={graph} view={data} look={look} subscribe={subscribe} />
        ) : null}
        {hover && hover.node.id !== props.selectedId ? (
          <HoverCard model={props.model} node={hover.node} x={hover.x} y={hover.y} />
        ) : null}
      </div>
      {pinToast.toast}
    </>
  )
}
