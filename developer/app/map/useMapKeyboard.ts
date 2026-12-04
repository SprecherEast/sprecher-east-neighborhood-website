import { useEffect } from 'react'

import { controlOwnsKey } from './keyTarget'
import { actionFor, singleCharacter } from './shortcuts'
import type { MapState } from './useMapState'

const PAN_STEP = 80
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

/**
 * The keyboard shortcuts (`shortcuts.ts`) and the arrow keys, for the whole page except while typing or in a dialog;
 * the single-key ones only while the reader has them on (`useSingleKeys`).
 */
export function useMapKeyboard(m: MapState) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null
      if (
        target &&
        (target.closest('input, textarea, select, [role="dialog"]') || target.isContentEditable)
      ) {
        if (e.key === 'Escape' && target.closest('input')) m.clearAll()
        return
      }
      // a focused button, tab, switch or handle answers Enter, Space and the arrows itself
      if (controlOwnsKey(e.target, e.key)) return
      const arrow = ARROWS[e.key]
      if (arrow && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        m.view.current?.panBy(-arrow[0] * PAN_STEP, -arrow[1] * PAN_STEP)
        return
      }
      // the reader may turn the single-key shortcuts off (WCAG 2.1.4)
      if (!m.singleKeys && singleCharacter(e)) return
      const action = actionFor(e)
      if (!action) return
      e.preventDefault()
      const run: Record<typeof action, () => void> = {
        search: () => {
          // focused at once when the box is there, so the next key typed lands in it, not on the page
          if (m.searchInput.current) m.searchInput.current.focus()
          else {
            m.setLeftOpen(true)
            window.setTimeout(() => m.searchInput.current?.focus(), 0)
          }
        },
        fit: () => m.view.current?.fit(),
        expand: m.expandAll,
        collapse: m.closeAll,
        dimension: () => m.setDimension((d) => (d === '2d' ? '3d' : '2d')),
        trace: m.startTrace,
        unpin: () => m.view.current?.unpinAll(),
        fullscreen: m.toggleFullscreen,
        layout: () => m.setLayout((l) => (l === 'organic' ? 'mind' : 'organic')),
        'zoom-in': () => m.view.current?.zoomBy(1.3),
        'zoom-out': () => m.view.current?.zoomBy(1 / 1.3),
        escape: m.clearAll,
        help: () => m.setHelpOpen(true),
        panel: () => m.setLeftOpen((open) => !open),
      }
      run[action]()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
}
