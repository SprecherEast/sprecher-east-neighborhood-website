import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { LayoutMode } from './engine'
import { collapseAllNodes, defaultLayers, reveal } from './mapState'
import type { MapViewHandle } from './MapView.client'
import { buildModel, visibility } from './model'
import { descendantCounts, importanceRadius, liftEdges, visibleVocabulary } from './overview'
import { shortestPath, type Route } from './path'
import { searchNodes } from './search'
import { buildStyles } from './style'
import type { MapGraph } from './types'
import { DESKTOP_QUERY, REDUCED_MOTION_QUERY, WIDE_QUERY, useMediaQuery } from './useMediaQuery'

export const EDITOR_KEY = 'sprecher-east-map-editor-folder'

const empty = <T>() => new Set<T>()

/** Everything the page remembers and does: what is shown, what is selected, and the actions on both. */
export function useMapState(graph: MapGraph) {
  const model = useMemo(() => buildModel(graph), [graph])
  const styles = useMemo(
    () =>
      buildStyles(
        Object.keys(graph.nodeTypes),
        graph.layers.map((l) => l.key),
      ),
    [graph],
  )
  const gapNodes = useMemo(
    () =>
      new Set(
        graph.gaps.flatMap((gap) => {
          const at = model.index.get(gap.node)
          return at === undefined ? [] : [at]
        }),
      ),
    [graph, model],
  )
  const layerCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const edge of model.edges) counts.set(edge.layer, (counts.get(edge.layer) ?? 0) + 1)
    return counts
  }, [model])

  const [layout, setLayout] = useState<LayoutMode>('free')
  const [layersOn, setLayersOn] = useState<ReadonlySet<string>>(() => defaultLayers(model))
  const [hiddenModules, setHiddenModules] = useState<ReadonlySet<string>>(empty)
  // opens on the overview: the site and its first level, each group folded, so the story reads at a glance
  const [collapsed, setCollapsed] = useState<ReadonlySet<number>>(() => collapseAllNodes(model))
  const [selected, setSelected] = useState(-1)
  const [pathFrom, setPathFrom] = useState(-1)
  const [route, setRoute] = useState<Route | null>(null)
  const [pinned, setPinned] = useState<ReadonlySet<number>>(empty)
  // a dragged part springs back home when let go, unless the reader asks to keep it where it is dropped
  const [keepDropped, setKeepDropped] = useState(false)
  const [query, setQuery] = useState('')
  const [leftOpen, setLeftOpen] = useState(true)
  const [detailsOpen, setDetailsOpen] = useState(true)
  const [helpOpen, setHelpOpen] = useState(false)
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState('')
  const [editorFolder, setEditorFolder] = useState('')
  const [rootWidth, setRootWidth] = useState(0)

  const root = useRef<HTMLDivElement>(null)
  const view = useRef<MapViewHandle>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const desktop = useMediaQuery(DESKTOP_QUERY)
  const wide = useMediaQuery(WIDE_QUERY)
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY)

  useEffect(() => {
    setEditorFolder(window.localStorage.getItem(EDITOR_KEY) ?? '')
    setRootWidth(root.current?.getBoundingClientRect().width ?? 1280)
  }, [])

  const say = useCallback((text: string) => {
    setStatus(text)
    window.setTimeout(() => setStatus((now) => (now === text ? '' : now)), 4000)
  }, [])

  const results = useMemo(() => searchNodes(model, query), [model, query])
  const shownNodes = useMemo(
    () => visibility(model, { collapsed, hiddenModules }),
    [model, collapsed, hiddenModules],
  )
  const descendants = useMemo(() => descendantCounts(model), [model])
  // a folded group is drawn larger the more it holds; an open one at its type's size, its parts around it
  const radii = useMemo(
    () =>
      Float64Array.from(model.nodes, (node, i) =>
        importanceRadius(styles.nodes[node.type].radius, collapsed.has(i) ? descendants[i] : 0),
      ),
    [model, styles, collapsed, descendants],
  )
  const edges = useMemo(() => liftEdges(model, shownNodes, layersOn), [model, shownNodes, layersOn])
  const vocabulary = useMemo(
    () => visibleVocabulary(model, shownNodes, edges),
    [model, shownNodes, edges],
  )
  const shownCount = useMemo(
    () => ({ nodes: shownNodes.filter(Boolean).length, edges: edges.length }),
    [shownNodes, edges],
  )

  const matches = useMemo(
    () => (query.trim() === '' ? empty<number>() : new Set(results.map((r) => r.node))),
    [query, results],
  )

  const select = useCallback(
    (node: number) => {
      if (node >= 0) {
        const next = reveal(model, node, collapsed, hiddenModules)
        if (next.collapsed !== collapsed) setCollapsed(next.collapsed)
        if (next.hiddenModules !== hiddenModules) setHiddenModules(next.hiddenModules)
        setDetailsOpen(true)
        if (pathFrom >= 0 && pathFrom !== node) {
          const found = shortestPath(model, pathFrom, node)
          setRoute(found)
          setPathFrom(-1)
          say(
            found
              ? `Path found: ${found.edges.length} step${found.edges.length === 1 ? '' : 's'}.`
              : 'No path between those two parts.',
          )
          if (found)
            for (const stop of found.nodes) {
              const open = reveal(model, stop, collapsed, hiddenModules)
              if (open.collapsed !== collapsed) setCollapsed(open.collapsed)
              if (open.hiddenModules !== hiddenModules) setHiddenModules(open.hiddenModules)
            }
        }
      }
      setSelected(node)
    },
    [model, collapsed, hiddenModules, pathFrom, say],
  )

  const toggleFold = useCallback(
    (node: number) => {
      if (model.children[node].length === 0) return
      setCollapsed((prev) => {
        const next = new Set(prev)
        if (!next.delete(node)) next.add(node)
        return next
      })
    },
    [model],
  )

  const startTrace = useCallback(() => {
    if (selected < 0) {
      say('Select a part first, then press T to trace a path from it.')
      return
    }
    setRoute(null)
    setPathFrom(selected)
    say(`Tracing from ${model.nodes[selected].name}. Pick the other end.`)
  }, [selected, model, say])

  const clearAll = useCallback(() => {
    setSelected(-1)
    setPathFrom(-1)
    setRoute(null)
    setQuery('')
    setHelpOpen(false)
  }, [])

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else if (root.current?.requestFullscreen) void root.current.requestFullscreen()
    else say('This browser cannot show the map full screen.')
  }, [say])

  return {
    model,
    styles,
    gapNodes,
    layerCounts,
    layout,
    setLayout,
    layersOn,
    setLayersOn,
    hiddenModules,
    setHiddenModules,
    collapsed,
    setCollapsed,
    selected,
    route,
    pinned,
    setPinned,
    keepDropped,
    setKeepDropped,
    query,
    setQuery,
    leftOpen,
    setLeftOpen,
    detailsOpen,
    setDetailsOpen,
    helpOpen,
    setHelpOpen,
    ready,
    setReady,
    status,
    editorFolder,
    setEditorFolder,
    rootWidth,
    root,
    view,
    searchInput,
    desktop,
    wide,
    reducedMotion,
    say,
    results,
    shownCount,
    matches,
    select,
    toggleFold,
    startTrace,
    clearAll,
    toggleFullscreen,
    shownNodes,
    descendants,
    radii,
    edges,
    vocabulary,
  }
}

export type MapState = ReturnType<typeof useMapState>
