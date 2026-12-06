import { useCallback, useRef } from 'react'

import type { ViewNode } from './view'

type Pickable = Pick<ViewNode, 'id' | 'level' | 'part' | 'module' | 'cluster'> & {
  collapsed?: boolean
  opens?: boolean
}

type Actions = {
  select: (part: number) => void
  toggleNode: (node: Pickable) => void
  /** MOCKUP (#1708): opens or closes a part one level */
  togglePart?: (part: number) => void
  setSelected: (part: number) => void
  setPicked: (id: string | null) => void
  setDetailsOpen: (open: boolean) => void
  /** Whether a domain or an area is open now */
  isOpen: (node: Pickable) => boolean
}

/** How long after a click opens a group a double-click on it is ignored, in ms. */
export const JUST_OPENED_MS = 600

/** What a click and a double-click on a node do: which of them opens or closes a group, and what shows its details. */
export function useNodePicks({
  select,
  toggleNode,
  togglePart,
  setSelected,
  setPicked,
  setDetailsOpen,
  isOpen,
}: Actions) {
  // the group a click has just opened: the second click of a double-click on it must not close it again
  const justOpened = useRef<{ id: string; at: number } | null>(null)

  const show = useCallback(
    (node: Pickable) => {
      setSelected(-1)
      setPicked(node.id)
      setDetailsOpen(true)
    },
    [setSelected, setPicked, setDetailsOpen],
  )

  /**
   * A click on a node shows its details; a closed group (a domain or an area) also opens, and a part, an open group
   * or the centre only select.
   */
  const pickNode = useCallback(
    (node: Pickable) => {
      justOpened.current = null
      // a part with parts folded inside it opens one level, and shows its details
      if (node.part >= 0 && node.opens && node.collapsed) {
        togglePart?.(node.part)
        justOpened.current = { id: node.id, at: Date.now() }
      }
      if (node.part >= 0) return select(node.part)
      if (node.collapsed && node.level !== 'root') {
        toggleNode(node)
        justOpened.current = { id: node.id, at: Date.now() }
      }
      show(node)
    },
    [select, toggleNode, togglePart, show],
  )

  /**
   * A double-click on a node, or a link to open it: an open group closes and a closed one opens (unless the click
   * before it just opened it); the centre and a part only show their details, and the map zooms to them.
   */
  const openNode = useCallback(
    (node: Pickable) => {
      // within 600 ms of opening a group, a double-click on it does nothing
      const opened =
        justOpened.current?.id === node.id && Date.now() - justOpened.current.at < JUST_OPENED_MS
      justOpened.current = null
      if (opened) return
      if (node.part >= 0 && node.opens) togglePart?.(node.part)
      if (node.part >= 0) return select(node.part)
      if (node.level !== 'root') toggleNode(node)
      show(node)
    },
    [select, toggleNode, togglePart, show],
  )

  /** A link to a group in a panel: opens it when it is closed, and otherwise only shows its details; never closes. */
  const revealNode = useCallback(
    (node: Pickable) => {
      justOpened.current = null
      if (node.part >= 0) return select(node.part)
      if (node.level !== 'root' && !isOpen(node)) toggleNode(node)
      show(node)
    },
    [select, toggleNode, show, isOpen],
  )

  return { pickNode, openNode, revealNode }
}
