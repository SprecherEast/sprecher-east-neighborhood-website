import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { buildClusters } from './clusters'
import { focusOf, legendVocabulary } from './focus'
import { defaultLayers, reveal } from './mapState'
import type { MapViewHandle } from './MapView.client'
import { buildModel } from './model'
import { routeFocus } from './routeFocus'
import { spreadColours } from './oklab'
import { searchNodes } from './search'
import { buildStyles } from './style'
import type { MapGraph } from './types'
import { DESKTOP_QUERY, REDUCED_MOTION_QUERY, WIDE_QUERY, useMediaQuery } from './useMediaQuery'
import { usePalette } from './usePalette'
import { useTrace } from './useTrace'
import { buildView, partId } from './view'

export const EDITOR_KEY = 'sprecher-east-map-editor-folder'
export type Dimension = '2d' | '3d'

const empty = <T>() => new Set<T>()

/** The theme's chart colours the areas' colours are spread from. */
const AREA_BASES = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6'] as const

/** Everything the page remembers and does: what is shown, what is in focus, and the actions on both. */
export function useMapState(graph: MapGraph) {
  const model = useMemo(() => buildModel(graph), [graph])
  const clusters = useMemo(() => buildClusters(model), [model])
  const styles = useMemo(() => buildStyles(graph.layers.map((l) => l.key)), [graph])
  const layerCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const edge of model.edges) counts.set(edge.layer, (counts.get(edge.layer) ?? 0) + 1)
    return counts
  }, [model])

  const [dimension, setDimension] = useState<Dimension>('2d')
  const [layersOn, setLayersOn] = useState<ReadonlySet<string>>(() => defaultLayers(model))
  const [hidden, setHidden] = useState<ReadonlySet<string>>(empty)
  // opens on the overview: one node per area, so the story reads at a glance
  const [open, setOpen] = useState<ReadonlySet<string>>(empty)
  const [selected, setSelected] = useState(-1)
  const [hovered, setHovered] = useState<string | null>(null)
  const [pinnedCount, setPinnedCount] = useState(0)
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
  const palette = usePalette()
  // the areas' colours, as distinct as the theme allows (`spreadColours`), from its own chart colours
  const areaColours = useMemo(
    () =>
      palette
        ? spreadColours(
            AREA_BASES.map((t) => palette.tokens[t]),
            clusters.list.length,
            palette.background,
          )
        : [],
    [palette, clusters],
  )

  useEffect(() => {
    setEditorFolder(window.localStorage.getItem(EDITOR_KEY) ?? '')
    setRootWidth(root.current?.getBoundingClientRect().width ?? 1280)
  }, [])

  const say = useCallback((text: string) => {
    setStatus(text)
    window.setTimeout(() => setStatus((now) => (now === text ? '' : now)), 4000)
  }, [])

  const results = useMemo(() => searchNodes(model, query), [model, query])
  const shown = useMemo(
    () => buildView(model, clusters, { open, hidden, layersOn }),
    [model, clusters, open, hidden, layersOn],
  )

  // functional updates, so several parts revealed at once (a traced path) all stay revealed
  const show = useCallback(
    (part: number) => {
      setOpen((prev) => reveal(clusters, part, prev, empty()).open)
      setHidden((prev) => reveal(clusters, part, empty(), prev).hidden)
    },
    [clusters],
  )
  const trace = useTrace(model, say, show)

  const select = useCallback(
    (part: number) => {
      if (part >= 0) {
        show(part)
        setDetailsOpen(true)
        trace.picked(part)
      }
      setSelected(part)
    },
    [show, trace],
  )

  const toggleCluster = useCallback((key: string) => {
    setOpen((prev) => {
      const next = new Set(prev)
      if (!next.delete(key)) next.add(key)
      return next
    })
  }, [])

  const closeAll = useCallback(() => {
    setOpen(empty())
    setSelected(-1)
  }, [])

  const selectedId = selected >= 0 ? partId(selected) : null
  // a hover counts only while its node is drawn: an area that has just opened is gone from under the pointer
  const hoveredShown = hovered && shown.nodes.some((n) => n.id === hovered) ? hovered : null
  const focus = useMemo(
    () =>
      trace.route
        ? routeFocus(clusters, shown.links, trace.route, open)
        : focusOf(shown.links, selectedId ?? hoveredShown),
    [trace.route, clusters, shown.links, open, selectedId, hoveredShown],
  )
  const vocabulary = useMemo(
    () => legendVocabulary(shown.nodes, shown.links, focus, open),
    [shown, focus, open],
  )

  const clearAll = useCallback(() => {
    setSelected(-1)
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
    styles,
    layerCounts,
    dimension,
    setDimension,
    layersOn,
    setLayersOn,
    hidden,
    setHidden,
    open,
    setOpen,
    toggleCluster,
    closeAll,
    selected,
    selectedId,
    setHovered,
    focus,
    route: trace.route,
    startTrace: () => trace.start(selected),
    pinnedCount,
    setPinnedCount,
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
