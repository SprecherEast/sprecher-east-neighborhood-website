import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'

import type { Focus } from './focus'
import type { GraphHandle } from './graphTypes'
import type { View } from './view'

/** What the camera was last asked to show: a part with its neighbours, an opened cluster, or everything. */
type Intent = { kind: 'focus'; id: string } | { kind: 'cluster'; key: string } | { kind: 'all' }

/** How long a camera move takes; with reduced motion it jumps. */
const MOVE_MS = 700
/** Time for an opened cluster's parts to spread before the camera frames them. */
const SPREAD_MS = 450
/** Time for the other view (3D is fetched on demand) to load and spread before the camera frames it. */
const SWITCH_MS = 1200

type CameraInput = {
  graph: RefObject<GraphHandle | null>
  view: View
  selectedId: string | null
  focus: Focus | null
  open: ReadonlySet<string>
  motion: boolean
  wake: () => void
}

/**
 * Moves the camera with what the reader does: to a part and its direct neighbours when it is selected, onto a
 * cluster when it is opened, back to the whole map when the clusters close. Each move is made at once and made
 * again, more exactly, when the layout settles, unless the reader has panned or zoomed since.
 */
export function useCamera({ graph, view, selectedId, focus, open, motion, wake }: CameraInput) {
  const intent = useRef<Intent>({ kind: 'all' })
  const readerMoved = useRef(false)
  // pending moves are dropped when the map goes away
  const timers = useRef(new Set<number>())
  useEffect(() => {
    const pending = timers.current
    return () => {
      for (const t of pending) window.clearTimeout(t)
      pending.clear()
    }
  }, [])
  const latest = useRef({ view, focus })
  latest.current = { view, focus }
  const ms = motion ? MOVE_MS : 0

  const run = useCallback(
    (what: Intent) => {
      const g = graph.current
      if (!g) return
      const { view: v, focus: f } = latest.current
      if (what.kind === 'all') return g.fit(ms)
      if (what.kind === 'cluster') return g.fit(ms, (n) => n.cluster === what.key)
      const node = v.nodes.find((n) => n.id === what.id)
      if (!node) return
      if (f && f.nodes.size > 1) g.fit(ms, (n) => f.nodes.has(n.id))
      else g.focusOn(node, ms)
    },
    [graph, ms],
  )

  const ask = useCallback(
    (what: Intent, delay: number) => {
      intent.current = what
      readerMoved.current = false
      wake()
      // the graph may still be loading (it is fetched on demand): try again shortly until it is there
      const later = (fn: () => void, ms: number) => {
        const t = window.setTimeout(() => {
          timers.current.delete(t)
          fn()
        }, ms)
        timers.current.add(t)
      }
      const attempt = (left: number) => {
        if (graph.current || left === 0) run(what)
        else later(() => attempt(left - 1), 150)
      }
      later(() => attempt(20), delay)
    },
    [graph, run, wake],
  )

  // the first layout is framed as soon as it has spread, and again when it settles
  useEffect(() => {
    ask({ kind: 'all' }, SPREAD_MS)
  }, [ask])

  useEffect(() => {
    if (selectedId) ask({ kind: 'focus', id: selectedId }, 80)
  }, [selectedId, ask])

  const before = useRef(open)
  useEffect(() => {
    const added = [...open].filter((key) => !before.current.has(key))
    const closedAll = open.size === 0 && before.current.size > 0
    before.current = open
    if (latest.current.focus && selectedId) return
    if (added.length > 0) ask({ kind: 'cluster', key: added[added.length - 1] }, SPREAD_MS)
    else if (closedAll) ask({ kind: 'all' }, SPREAD_MS)
  }, [open, selectedId, ask])

  /** The layout came to rest: make the last move again, exactly, unless the reader has taken over. */
  const onSettled = useCallback(() => {
    if (!readerMoved.current) run(intent.current)
    readerMoved.current = true
  }, [run])

  /** The reader panned or zoomed: the camera is theirs until the next selection. */
  const onReaderMove = useCallback(() => {
    readerMoved.current = true
  }, [])

  return useMemo(
    () => ({
      onSettled,
      onReaderMove,
      fitAll: () => ask({ kind: 'all' }, 0),
      frameCluster: (key: string) => ask({ kind: 'cluster', key }, 0),
      /** After the view changes between 2D and 3D: the part in focus, else the whole map, once the new view has spread */
      reframe: () =>
        ask(intent.current.kind === 'focus' ? intent.current : { kind: 'all' }, SWITCH_MS),
    }),
    [onSettled, onReaderMove, ask],
  )
}
