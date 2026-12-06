import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { buildClusters } from './clusters'
import { buildLayerIndex, countLayerLines } from './layers'
import { standIn } from './viewLinks'
import { framingFocus, legendVocabulary, resolveFocus } from './focus'
import { buildHierarchy, foldedAway } from './domains'
import { defaultLayers } from './mapState'
import type { MapViewHandle } from './MapView.client'
import { buildModel } from './model'
import { routeFocus } from './routeFocus'
import { searchNodes } from './search'
import { buildStyles } from './style'
import type { MapGraph } from './types'
import { DESKTOP_QUERY, REDUCED_MOTION_QUERY, WIDE_QUERY, useMediaQuery } from './useMediaQuery'
import { usePalette } from './usePalette'
import { useTrace } from './useTrace'
import { forcedParts } from './reveal'
import { useDrill } from './useDrill'
import { useNodePicks } from './useNodePicks'
import { buildView, hubIdOf, viewIdOf } from './view'
import { useSingleKeys } from './useSingleKeys'
import { useDomainColours } from './useDomainColours'
import { useStatus } from './useStatus'

/** How the map is laid out: by the forces alone, or as a mind map in rings around the root. */
export type Layout = 'organic' | 'mind'

export const EDITOR_KEY = 'sprecher-east-map-editor-folder'
export type Dimension = '2d' | '3d'

/** Everything the page remembers and does: what is shown, what is in focus, and the actions on both. */
export function useMapState(graph: MapGraph) {
  const model = useMemo(() => buildModel(graph), [graph])
  const clusters = useMemo(() => buildClusters(model), [model])
  const tree = useMemo(() => buildHierarchy(model, clusters), [model, clusters])
  const drill = useDrill(clusters, tree)
  const styles = useMemo(() => buildStyles(model.graph.layers.map((l) => l.key)), [model])
  const layerCounts = useMemo(() => countLayerLines(model), [model])
  const layerIndex = useMemo(() => buildLayerIndex(model, clusters, tree), [model, clusters, tree])

  const [dimension, setDimension] = useState<Dimension>('2d')
  const [layersOn, setLayersOn] = useState<ReadonlySet<string>>(() => defaultLayers(model))
  const [layout, setLayout] = useState<Layout>('organic')
  const [selected, setSelected] = useState(-1)
  // the root, a domain or an area picked for its details (a part is `selected`)
  const [picked, setPicked] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [pinnedCount, setPinnedCount] = useState(0)
  // a dragged part stays where it is dropped, unless the reader turns that off
  const [keepDropped, setKeepDropped] = useState(true)
  const [singleKeys, setSingleKeys] = useSingleKeys()
  const [query, setQuery] = useState('')
  const [leftOpen, setLeftOpen] = useState(true)
  const [detailsOpen, setDetailsOpen] = useState(true)
  const [helpOpen, setHelpOpen] = useState(false)
  const [ready, setReady] = useState(false)
  const [status, say] = useStatus()
  const [editorFolder, setEditorFolder] = useState('')
  const [rootWidth, setRootWidth] = useState(0)

  const root = useRef<HTMLDivElement>(null)
  const view = useRef<MapViewHandle>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const desktop = useMediaQuery(DESKTOP_QUERY)
  const wide = useMediaQuery(WIDE_QUERY)
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY)
  const palette = usePalette(root)
  const areaColours = useDomainColours(palette, tree)

  useEffect(() => {
    setEditorFolder(window.localStorage.getItem(EDITOR_KEY) ?? '')
    setRootWidth(root.current?.getBoundingClientRect().width ?? 1280)
  }, [])

  // an area the map folds away is found as its group or its one part, never as itself
  const results = useMemo(
    () => searchNodes(model, query, undefined, (i) => foldedAway(clusters, tree, i)),
    [model, query, clusters, tree],
  )
  const { rootOpen, modulesOpen, open, hidden, reveal, showPart, showHub } = drill
  // functional updates, so several parts revealed at once (a traced path) all stay revealed
  const show = useCallback(
    (part: number) => {
      const hub = hubIdOf(tree, part)
      if (hub) showHub(tree.groupPart.get(part))
      else showPart(clusters.clusterOf[part])
    },
    [clusters, tree, showPart, showHub],
  )
  const trace = useTrace(model, say, show)

  // the selection, what it reveals and a traced route's stops are drawn whatever their switches
  const extra = useMemo(
    () => forcedParts(model, selected, reveal, trace.route),
    [model, selected, reveal, trace.route],
  )
  const layered = useMemo(
    () => ({ extra, partsOpen: drill.partsOpen, foldsOpen: drill.foldsOpen, layers: layerIndex }),
    [extra, drill.partsOpen, drill.foldsOpen, layerIndex],
  )
  const shown = useMemo(
    () =>
      buildView(model, clusters, tree, {
        rootOpen,
        modulesOpen,
        open,
        hidden,
        layersOn,
        reveal,
        ...layered,
      }),
    [model, clusters, tree, rootOpen, modulesOpen, open, hidden, layersOn, reveal, layered],
  )

  const select = useCallback(
    (part: number) => {
      // the site and a group are drawn as the root and a domain: they are picked as those, as a click does
      const hub = part >= 0 ? hubIdOf(tree, part) : undefined
      if (part >= 0) {
        show(part)
        setDetailsOpen(true)
        setPicked(hub ?? null)
        trace.picked(part)
      }
      // the list item that was pointed at may be gone, and no pointer-leave comes for it
      setHovered(null)
      setSelected(hub ? -1 : part)
    },
    [show, trace, tree],
  )

  const { pickNode, openNode, revealNode } = useNodePicks({
    select,
    toggleNode: drill.toggleNode,
    togglePart: drill.togglePart,
    setSelected,
    setPicked,
    setDetailsOpen,
    isOpen: (node) =>
      node.level === 'module' ? modulesOpen.has(node.module) : open.has(node.cluster),
  })

  /** A click on empty space: nothing is selected or picked, and the hover is gone. */
  const clearSelection = useCallback(() => {
    select(-1)
    setPicked(null)
  }, [select])

  // Collapse, or Expand all, drops the pick: Expand all shows everything lit and named, which a pick would fade
  const drillAll = useCallback(
    (open: boolean) => {
      if (open) drill.expandAll()
      else drill.collapseAll()
      setSelected(-1)
      setPicked(null)
    },
    [drill],
  )
  const closeAll = useCallback(() => drillAll(false), [drillAll])
  const expandAll = useCallback(() => drillAll(true), [drillAll])

  // an area's own part is the area; a part not drawn on its own its stand-in (MOCKUP #1708)
  const selectedId = standIn(model, clusters, tree, shown, selected, picked)
  // the hover (on the map or on a name in a panel) wins over the selection; a traced path replaces both
  const drawn = useMemo(() => new Set(shown.nodes.map((n) => n.id)), [shown])
  const traceFocus = useMemo(
    () => (trace.route ? routeFocus(clusters, tree, shown.links, trace.route, drawn) : null),
    [trace.route, clusters, tree, shown.links, drawn],
  )
  // what the camera frames follows the selection alone: a hover lights things, it never moves the camera
  const framing = useMemo(
    () => framingFocus({ links: shown.links, selected: selectedId, trace: traceFocus }),
    [shown.links, selectedId, traceFocus],
  )
  const hoveredShown = hovered !== null && drawn.has(hovered) ? hovered : null
  const focus = useMemo(
    () =>
      resolveFocus({
        links: shown.links,
        drawn,
        hovered,
        selected: selectedId,
        trace: traceFocus,
      }),
    [shown, drawn, selectedId, hovered, traceFocus],
  )
  // a name in a panel lights its part on the map, as hovering it there would (a part that is not drawn does nothing)
  const hoverPart = useCallback(
    (part: number | null) => setHovered(part === null ? null : viewIdOf(clusters, tree, part)),
    [clusters, tree],
  )
  const vocabulary = useMemo(
    () => legendVocabulary(shown.nodes, shown.links, focus, open),
    [shown, focus, open],
  )

  const clearAll = useCallback(() => {
    setSelected(-1)
    setPicked(null)
    trace.clear()
    setQuery('')
    setHelpOpen(false)
  }, [trace])

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else if (root.current?.requestFullscreen) void root.current.requestFullscreen()
    else say('This browser cannot show the map full screen.')
  }, [say])

  return {
    model,
    clusters,
    tree,
    drill,
    layout,
    setLayout,
    picked,
    setPicked,
    pickNode,
    openNode,
    revealNode,
    clearSelection,
    styles,
    layerCounts,
    layerIndex,
    dimension,
    setDimension,
    layersOn,
    setLayersOn,
    hidden,
    open,
    closeAll,
    expandAll,
    selected,
    selectedId,
    setHovered,
    hoveredShown,
    hoverPart,
    focus,
    framing,
    route: trace.route,
    startTrace: () => trace.start(selected),
    pinnedCount,
    setPinnedCount,
    keepDropped,
    setKeepDropped,
    singleKeys,
    setSingleKeys,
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
    palette,
    areaColours,
    say,
    results,
    shown,
    select,
    clearAll,
    toggleFullscreen,
    vocabulary,
  }
}

export type MapState = ReturnType<typeof useMapState>
