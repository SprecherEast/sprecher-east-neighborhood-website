import { useEffect } from 'react'

import { controlOwnsKey } from './keyTarget'
import { collapseAllNodes } from './mapState'
import { connections } from './links'
import { actionFor } from './shortcuts'
import type { MapState } from './useMapState'

const PAN_STEP = 80

/** The keyboard shortcuts (`shortcuts.ts`) and the arrow keys, for the whole page except while typing or in a dialog. */
export function useMapKeyboard(m: MapState) {
  const {
    model,
    selected,
    shownNodes,
    view,
    searchInput,
    select,
    toggleFold,
    startTrace,
    clearAll,
    toggleFullscreen,
  } = m
  const { setLeftOpen, setCollapsed, setLayout, setHelpOpen } = m
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null
      if (
        target &&
        (target.closest('input, textarea, select, [role="dialog"]') || target.isContentEditable)
      ) {
        if (e.key === 'Escape' && target.closest('input')) clearAll()
        return
      }
      // a focused button, tab, switch or handle answers Enter, Space and the arrows itself
      if (controlOwnsKey(e.target, e.key)) return
      const arrow = (
        { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<
          string,
          [number, number]
        >
      )[e.key]
      if (arrow && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        if (selected >= 0 && !e.shiftKey) {
          const c = connections(model, selected)
          const linked = [
            ...c.uses.map((x) => x.other),
            ...c.usedBy.map((x) => x.other),
            ...c.children,
            ...(c.parent >= 0 ? [c.parent] : []),
          ].filter((n) => shownNodes[n])
          const next =
            view.current?.neighbourInDirection(selected, linked, arrow[0], arrow[1]) ?? -1
          if (next >= 0) select(next)
        } else view.current?.panBy(-arrow[0] * PAN_STEP, -arrow[1] * PAN_STEP)
        return
      }
      const action = actionFor(e)
      if (!action) return
      e.preventDefault()
      switch (action) {
        case 'search':
          setLeftOpen(true)
          window.setTimeout(() => searchInput.current?.focus(), 0)
          break
        case 'fit':
          view.current?.fit()
          break
        case 'expand':
          setCollapsed(new Set())
          break
        case 'collapse':
          setCollapsed(collapseAllNodes(model))
          break
        case 'layout':
          setLayout((l) => (l === 'free' ? 'mind' : 'free'))
          break
        case 'trace':
          startTrace()
          break
        case 'unpin':
          view.current?.unpinAll()
          break
        case 'fullscreen':
          toggleFullscreen()
          break
        case 'zoom-in':
          view.current?.zoomBy(1.3)
          break
        case 'zoom-out':
          view.current?.zoomBy(1 / 1.3)
          break
        case 'toggle-fold':
          if (selected >= 0) toggleFold(selected)
          break
        case 'escape':
          clearAll()
          break
        case 'help':
          setHelpOpen(true)
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
}
