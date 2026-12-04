import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'

import type { Focus } from './focus'
import { canFrame, type Rect } from './fitView'
import { framedNodes } from './framing'
import type { GraphHandle } from './graphTypes'
import { useOnChange } from './useOnChange'
import type { View } from './view'

/** What the camera was last asked to show: a node with its neighbours, or everything. */
type Intent = { kind: 'focus'; id: string } | { kind: 'all' }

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
  /** How far the map is opened (the root, the domains, the areas), as one key that changes with it */
  drill: string
  /** The room the panels leave, as one key that changes with it even when the drawing keeps its size (a phone sheet folded) */
  roomKey: string
  motion: boolean
  wake: () => void
  /** The part of the drawing nothing covers now, where the camera frames what it shows */
  freeRoom: () => Rect
}

type Now = RefObject<{ view: View; focus: Focus | null; freeRoom: () => Rect }>

/** Makes the move `what` asks for into the free room, over `ms`. */
function frame(graph: RefObject<GraphHandle | null>, latest: Now, what: Intent, ms: number) {
  const g = graph.current
  if (!g) return
  const { view: v, focus: f, freeRoom } = latest.current
  const free = freeRoom()
  // nothing is left free (a phone's controls opened over its details): no move, so the reader's view survives
  if (!canFrame(free)) return
  if (what.kind === 'all') return g.fit(ms, free)
  if (!v.nodes.some((n) => n.id === what.id)) return
  // an open area with its parts, a part with its neighbours, a hub with what it is joined to (`framing.ts`)
  const { ids, close } = framedNodes(v.nodes, f, what.id)
  g.fit(ms, free, (n) => ids.has(n.id), close)
}

/**
 * Whether the reader's own view still shows what the camera was framing: always for the whole map, which they
 * chose to pan or zoom; for a node, while it sits on screen inside the free room. Where the drawing cannot tell
 * (3D), it does not, and the camera frames again.
 */
function stillShown(graph: RefObject<GraphHandle | null>, what: Intent, latest: Now): boolean {
  if (what.kind === 'all') return true
  const g = graph.current
  const now = latest.current
  const node = now.view.nodes.find((n) => n.id === what.id)
  const at = node && g ? g.toScreen(node.x ?? 0, node.y ?? 0) : null
  if (!at) return false
  const free = now.freeRoom()
  return at.x >= free.x && at.x <= free.x + free.w && at.y >= free.y && at.y <= free.y + free.h
}

/**
 * Moves the camera with what the reader does: to a part and its direct neighbours when it is selected, onto a
 * cluster when it is opened, back to the whole map when the clusters close. Each move is made at once and made
 * again, more exactly, when the layout settles, unless the reader has panned or zoomed since.
 */
export function useCamera(input: CameraInput) {
  const { graph, view, selectedId, focus, drill, roomKey, motion, wake } = input
  const intent = useRef<Intent>({ kind: 'all' })
  const readerMoved = useRef(false)
  // the move was made again, exactly, when the layout settled
  const refined = useRef(false)
  // pending moves are dropped when the map goes away
  const timers = useRef(new Set<number>())
  useEffect(() => {
    const pending = timers.current
    return () => {
      for (const t of pending) window.clearTimeout(t)
      pending.clear()
    }
  }, [])
  const latest = useRef({ view, focus, freeRoom: input.freeRoom })
  latest.current = { view, focus, freeRoom: input.freeRoom }
  const ms = motion ? MOVE_MS : 0

  const run = useCallback((what: Intent) => frame(graph, latest, what, ms), [graph, ms])

  const ask = useCallback(
    (what: Intent, delay: number) => {
      intent.current = what
      readerMoved.current = false
      refined.current = false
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

  // whatever opens or closes (a click, Expand all, Collapse) is framed once it has spread: the picked node with
  // what it opened, else everything drawn, so nothing is left cut by an edge
  const before = useRef(drill)
  useEffect(() => {
    if (before.current === drill) return
    before.current = drill
    ask(
      latest.current.focus && selectedId ? { kind: 'focus', id: selectedId } : { kind: 'all' },
      SPREAD_MS,
    )
  }, [drill, selectedId, ask])

  /** The layout came to rest: make the last move again, exactly, unless the reader has taken over. */
  const onSettled = useCallback(() => {
    if (!readerMoved.current && !refined.current) run(intent.current)
    refined.current = true
  }, [run])

  /**
   * The drawing changed size, or the room on it did (a panel opened, closed or folded): it is woken, since a resized
   * canvas is blank until drawn again, and the same move is made again into the room it has now. A view the reader
   * set is kept while the part in focus is still in that room (`stillShown`).
   */
  const onResize = useCallback(() => {
    wake()
    if (readerMoved.current && stillShown(graph, intent.current, latest)) return
    run(intent.current)
  }, [graph, run, wake])

  // the room changed with no resize (a phone's controls sheet folded over the drawing): the same as a resize
  useOnChange(roomKey, onResize)

  /** The reader panned or zoomed: the camera is theirs until the next selection. */
  const onReaderMove = useCallback(() => {
    readerMoved.current = true
  }, [])

  return useMemo(
    () => ({
      onSettled,
      onResize,
      onReaderMove,
      fitAll: () => ask({ kind: 'all' }, 0),
      center: (id: string) => ask({ kind: 'focus', id }, 0),
      /** After the view changes between 2D and 3D: the part in focus, else the whole map, once the new view has spread */
      reframe: () =>
        ask(intent.current.kind === 'focus' ? intent.current : { kind: 'all' }, SWITCH_MS),
    }),
    [onSettled, onResize, onReaderMove, ask],
  )
}
