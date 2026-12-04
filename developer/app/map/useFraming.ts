import { useEffect, useMemo, useState, type RefObject } from 'react'

import type { Insets } from './MapView.client'
import {
  controlsReach,
  DETAILS_REACH,
  DOCK_MIN_WIDTH,
  FOOTER_HEIGHT,
  LEGEND_MIN_PAGE_WIDTH,
  PANEL_GAP,
  reservedSides,
} from './panelFrame'

type FramingInput = {
  desktop: boolean
  wide: boolean
  leftOpen: boolean
  detailsOpen: boolean
  /** What the details show: a part's id, or the picked root, domain or area; null for nothing */
  selected: string | null
  rootWidth: number
  root: RefObject<HTMLDivElement | null>
}

/** On a phone, how tall the top sheet (the controls) and the bottom sheet (the details) stand while reduced or open. */
function useSheetRoom(root: RefObject<HTMLDivElement | null>, phone: boolean, layout: string) {
  const [room, setRoom] = useState({ top: 0, bottom: 0 })
  useEffect(() => {
    const el = root.current
    if (!phone || !el) return
    const measure = () => {
      const sheet = (edge: string) => {
        const panel = el.querySelector<HTMLElement>(`[data-sheet="${edge}"]`)
        // an opened controls sheet floats over the map for a moment; only its reduced height is kept free
        if (!panel || (edge === 'top' && panel.dataset.reduced !== 'true')) return null
        return panel.getBoundingClientRect().height
      }
      setRoom((was) => ({
        top: sheet('top') ?? (el.querySelector('[data-sheet="top"]') ? was.top : 0),
        bottom: sheet('bottom') ?? 0,
      }))
    }
    const observer = new ResizeObserver(measure)
    el.querySelectorAll('[data-sheet]').forEach((panel) => observer.observe(panel))
    measure()
    return () => observer.disconnect()
    // `layout` changes when a panel opens or closes, so the new one is observed
  }, [root, phone, layout])
  return room
}

/** Whether the panel named `label` is reduced to its title bar now (its `data-reduced`), watched as it changes. */
function usePanelReduced(root: RefObject<HTMLDivElement | null>, label: string, layout: string) {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const panel = root.current?.querySelector<HTMLElement>(`[aria-label="${label}"]`)
    if (!panel) return
    const read = () => setReduced(panel.dataset.reduced === 'true')
    const watcher = new MutationObserver(read)
    watcher.observe(panel, { attributes: true, attributeFilter: ['data-reduced'] })
    read()
    return () => watcher.disconnect()
    // `layout` changes when a panel opens or closes, so a new panel is watched
  }, [root, label, layout])
  return reduced
}

/** Where the map is drawn (the room the panels keep at each edge) and whether, and where, the legend docks. */
export function useFraming({
  desktop,
  wide,
  leftOpen,
  detailsOpen,
  selected,
  rootWidth,
  root,
}: FramingInput) {
  const details = detailsOpen && selected !== null
  // the panel's own reduced state decides: below CROWDED_WIDTH it folds itself while the details are open
  // (ControlsPanel), and a reader may open it again
  const layout = `${leftOpen}|${details}|${selected}`
  const reduced = usePanelReduced(root, 'Map controls', layout)
  // reduced to its title bar, the details float over the top like a bar, which the camera keeps clear of
  const detailsReduced = usePanelReduced(root, 'Details', layout)
  const sides = reservedSides(
    rootWidth,
    controlsReach({ desktop, open: leftOpen, reduced }),
    wide && details && !detailsReduced ? DETAILS_REACH : 0,
  )
  const sheets = useSheetRoom(root, !desktop, layout)
  const dockLeft = sides.left || PANEL_GAP
  const dockRight = sides.right || PANEL_GAP
  const docked =
    wide && rootWidth >= LEGEND_MIN_PAGE_WIDTH && rootWidth - dockLeft - dockRight >= DOCK_MIN_WIDTH
  const insets: Insets = useMemo(
    () =>
      desktop
        ? { top: 0, right: sides.right, bottom: FOOTER_HEIGHT, left: sides.left }
        : {
            top: leftOpen && sheets.top > 0 ? sheets.top + PANEL_GAP : 0,
            right: 0,
            bottom: Math.max(FOOTER_HEIGHT, details ? sheets.bottom + PANEL_GAP : 0),
            left: 0,
          },
    [desktop, sides.left, sides.right, leftOpen, sheets, details],
  )
  // a phone's opened controls sheet floats over the drawing, so folding it changes the room but not the drawing's size
  const roomKey = desktop ? '' : `controls-${reduced ? 'reduced' : 'open'}`
  return { insets, docked, dockLeft, dockRight, roomKey }
}
