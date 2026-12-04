import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'

import { FLY_MS } from './entrance'
import { FRAME_MS, REFRAME_MS } from './frameSelection'
import type { Focus } from './focus'
import { canFrame, type Rect } from './fitView'
import { parentId } from './carry'
import { framedNodes } from './framing'
import type { GraphHandle } from './graphTypes'
import { useOnChange } from './useOnChange'
import type { View } from './view'

/** What the camera was last asked to show: a node with its neighbours, or everything. */
type Intent =
  | { kind: 'focus'; id: string }
  // the first framing waits for the layout to be drawn; with motion it flies in from far out (`entrance`)
  | { kind: 'all'; opening?: true; entrance?: true; ms?: number }

/** How long a camera move takes; with reduced motion it jumps. */
const MOVE_MS = 750
/** Time for an opened cluster's parts to spread before the camera frames them. */
const SPREAD_MS = 450
/** After a group opens: the wait before looking, how near the free room's edge a child counts as cut, the fit's time. */
const OPENED_WAIT_MS = 650
const OPENED_EDGE = 30
const OPENED_FIT_MS = 800
/** A double-click's zoom or fit takes this long, in ms. */
const DOUBLE_CLICK_FIT_MS = 850
/** The least between two steps of following the part in focus while the layout settles. */
const FOLLOW_MS = 0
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

type Now = RefObject<{
  view: View
  focus: Focus | null
  freeRoom: () => Rect
  selectedId: string | null
  motion: boolean
}>

/** Makes the move `what` asks for into the free room, over `ms`. */
function frame(
  graph: RefObject<GraphHandle | null>,
  latest: Now,
  what: Intent,
  ms: number,
  flies = false,
  follow = false,
) {
  const g = graph.current
  if (!g) return
  const { view: v, freeRoom } = latest.current
  const free = freeRoom()
  // nothing is left free (a phone's controls opened over its details): no move, so the reader's view survives
  if (!canFrame(free)) return
  if (what.kind === 'all') return flies ? g.fit(ms, free, undefined, false, true) : g.fit(ms, free)
  if (!v.nodes.some((n) => n.id === what.id)) return
  // the part with its tree children and its neighbours, the 24 nearest (`framing.ts`, `frameSelection.ts`); where the
  // drawing cannot frame by the formula (3D), the part and those are fitted
  const ids = framedNodes(v.nodes, v.links, what.id)
  if (g.frame) return g.frame(what.id, ids, free, ms === 0 ? 0 : FRAME_MS, follow)
  g.fit(ms, free, (n) => ids.has(n.id), true)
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
  // how many asked-for moves have not run yet, and whether the opening is being waited for
  const pending = useRef(0)
  const chain = useRef(false)
  useEffect(() => {
    const waiting = timers.current
    return () => {
      for (const t of waiting) window.clearTimeout(t)
      waiting.clear()
      // the dropped moves never run (strict mode drops them and sets up again): none is left counted or waited for
      pending.current = 0
      chain.current = false
    }
  }, [])
  const latest = useRef({ view, focus, freeRoom: input.freeRoom, selectedId, motion })
  latest.current = { view, focus, freeRoom: input.freeRoom, selectedId, motion }

  // when the move now running ends, and how many asked-for moves have not run yet: the part in focus is followed
  // only once both are over
  const movingUntil = useRef(0)
  // the motion is read when a move runs, not when it was asked for: reduced motion may be found in between
  const run = useCallback(
    (what: Intent) => {
      const moves = latest.current.motion
      const flies = moves && what.kind === 'all' && what.entrance === true
      const ms = flies ? FLY_MS : moves ? (what.kind === 'all' && what.ms ? what.ms : MOVE_MS) : 0
      // a selection's flight takes its own time, not a plain move's
      movingUntil.current = Date.now() + (what.kind === 'focus' && ms > 0 ? FRAME_MS : ms)
      frame(graph, latest, what, ms, flies)
    },
    [graph],
  )
  const followedAt = useRef(0)

  /** The opening's fly-in or fit has run. */
  const opened = useRef(false)
  const ask = useCallback(
    (what: Intent, delay: number) => {
      intent.current = what
      readerMoved.current = false
      refined.current = false
      pending.current += 1
      wake()
      // the graph may still be loading (it is fetched on demand): try again shortly until it is there
      const later = (fn: () => void, ms: number) => {
        const t = window.setTimeout(() => {
          timers.current.delete(t)
          fn()
        }, ms)
        timers.current.add(t)
      }
      // the opening looks again sooner, as it only waits for the first draw
      const opening = what.kind === 'all' && what.opening === true
      // (a slow load, or a phone, may take well past three seconds to bring the graph: it is waited for, not given up on)
      const [poll, tries] = opening ? [40, 750] : [150, 20]
      const attempt = (left: number) => {
        // the opening waits for the layout to be drawn, or its fly-in would be lost
        const ready =
          what.kind === 'all' && what.opening ? graph.current?.ready?.() !== false : true
        if ((graph.current && ready) || left === 0) {
          pending.current = Math.max(0, pending.current - 1)
          run(what)
          if (what.kind === 'all' && what.opening) {
            opened.current = true
            chain.current = false
          }
          if (what.kind === 'all' && what.opening && intent.current === what) {
            // the opening is fitted once, after its first ticks, and flown to: never fitted again at rest
            refined.current = what.entrance === true && latest.current.motion
            intent.current = { kind: 'all' }
          }
        } else later(() => attempt(left - 1), poll)
      }
      later(() => attempt(tries), delay)
      // a selection is framed once more later, unless the reader has moved the view since
      if (what.kind === 'focus')
        later(() => {
          if (!readerMoved.current && intent.current === what) run(what)
        }, delay + REFRAME_MS)
    },
    [graph, run, wake],
  )

  // the first layout was settled before it was drawn, so the camera frames it as soon as it is drawn: with motion
  // by flying in from far out, with reduced motion at once
  useEffect(() => {
    // asked again until it has run: strict mode runs the effect twice and clears the first run's timers on the way
    if (opened.current || chain.current) return
    chain.current = true
    ask(motion ? { kind: 'all', opening: true, entrance: true } : { kind: 'all', opening: true }, 0)
  }, [ask, motion])

  useEffect(() => {
    if (selectedId) ask({ kind: 'focus', id: selectedId }, 80)
  }, [selectedId, ask])

  // a group opened with nothing selected in it: after a pause, if a child is off screen (its centre within 30 px of the
  // free room's edge), the group and its children are fitted over 800 ms, closer than the zoom now only down to 1.1;
  // what closes, or opens with a selection, is framed as the selection or the whole map once it has spread
  const before = useRef(drill)
  const seen = useRef(new Set(view.nodes.map((n) => n.id)))
  useEffect(() => {
    const was = seen.current
    seen.current = new Set(view.nodes.map((n) => n.id))
    if (before.current === drill) return
    before.current = drill
    const added = view.nodes.filter((n) => !was.has(n.id))
    if (latest.current.focus && selectedId) return ask({ kind: 'focus', id: selectedId }, SPREAD_MS)
    if (added.length === 0) return ask({ kind: 'all' }, SPREAD_MS)
    const addedIds = new Set(added.map((n) => n.id))
    const group = new Set(added.flatMap((n) => [n.id, parentId(n) ?? n.id]))
    const t = window.setTimeout(() => {
      timers.current.delete(t)
      const g = graph.current
      const free = latest.current.freeRoom()
      if (!g?.fitOpened || !canFrame(free)) return
      const off = latest.current.view.nodes.some((n) => {
        // only the newly shown children are looked at, never the group they opened from
        if (!addedIds.has(n.id)) return false
        const at = g.toScreen(n.x ?? 0, n.y ?? 0)
        return (
          !at ||
          at.x < free.x + OPENED_EDGE ||
          at.x > free.x + free.w - OPENED_EDGE ||
          at.y < free.y + OPENED_EDGE ||
          at.y > free.y + free.h - OPENED_EDGE
        )
      })
      if (off) g.fitOpened(group, free, latest.current.motion ? OPENED_FIT_MS : 0)
    }, OPENED_WAIT_MS)
    timers.current.add(t)
  }, [drill, selectedId, ask, view.nodes, graph])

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

  /**
   * The layout took a step: the part in focus is framed again, at once, so the view follows it while the layout
   * settles. The reader's own pan or zoom ends it, and a move still flying is let finish first.
   */
  const onTick = useCallback(() => {
    const what = intent.current
    // only a part that is still selected is followed, and only once every move asked for has run and finished
    if (what.kind !== 'focus' || readerMoved.current || what.id !== latest.current.selectedId)
      return
    const now = Date.now()
    if (pending.current > 0 || now < movingUntil.current + FOLLOW_MS) return
    if (now - followedAt.current < FOLLOW_MS) return
    followedAt.current = now
    frame(graph, latest, what, 0, false, true)
  }, [graph])

  /** The reader panned or zoomed: the camera is theirs until the next selection. */
  const onReaderMove = useCallback(() => {
    readerMoved.current = true
  }, [])

  /** A pan or zoom by key or button is the reader's move too: following stops and a flight in progress ends. */
  const panBy = useCallback(
    (dx: number, dy: number, ms: number) => {
      onReaderMove()
      graph.current?.stop?.()
      graph.current?.panBy(dx, dy, ms)
    },
    [graph, onReaderMove],
  )
  const zoomBy = useCallback(
    (factor: number, ms: number) => {
      onReaderMove()
      graph.current?.stop?.()
      graph.current?.zoomBy(factor, ms)
    },
    [graph, onReaderMove],
  )

  return useMemo(
    () => ({
      onSettled,
      onTick,
      onResize,
      onReaderMove,
      panBy,
      zoomBy,
      /** A double-click on empty space: everything fitted over 850 ms */
      fitAll: () => ask({ kind: 'all', ms: DOUBLE_CLICK_FIT_MS }, 0),
      /** A double-click on a part or the centre: zoomed to at `max(k, 1.4)` over 850 ms */
      zoomTo: (id: string) =>
        graph.current?.zoomTo?.(id, latest.current.motion ? DOUBLE_CLICK_FIT_MS : 0),
      center: (id: string) => ask({ kind: 'focus', id }, 0),
      /** After the view changes between 2D and 3D: the part in focus, else the whole map, once the new view has spread */
      reframe: () =>
        ask(intent.current.kind === 'focus' ? intent.current : { kind: 'all' }, SWITCH_MS),
    }),
    [onSettled, onTick, onResize, onReaderMove, panBy, zoomBy, ask, graph],
  )
}
