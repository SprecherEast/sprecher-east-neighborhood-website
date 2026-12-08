'use client'

import React, { useEffect, useRef, useState, type RefObject } from 'react'

import { dragHeight, isTap, settle, type SheetEdge } from './sheetDrag'

/** The tab's size in CSS pixels, whole numbers so its grip lines land on whole pixels (`map.css`). */
const TAB_WIDTH = 68
const TAB_HEIGHT = 22
/** How far the tab reaches over the sheet's own edge, covering its hairline so tab and sheet read as one piece. */
const TAB_OVERLAP = 2

export type SheetTabProps = {
  /** The edge of the screen the sheet sits along; the tab is on its other edge, the one facing the map */
  edge: SheetEdge
  /** The sheet the tab belongs to, which it follows and resizes */
  sheet: RefObject<HTMLElement | null>
  /** The sheet's scrolling body: what folding hides, so the sheet's folded height is its height without it */
  body: RefObject<HTMLElement | null>
  reduced: boolean
  setReduced: (reduced: boolean) => void
  /** The sheet's height while it follows the tab, in CSS pixels, and `null` once it is let go */
  onDragHeight: (height: number | null) => void
}

type Place = { left: number; top: number }

/** Where the tab sits: centred on the sheet, on whole pixels, over the edge that faces the map. */
function placeOf(sheet: HTMLElement, edge: SheetEdge): Place {
  const left = Math.round(sheet.offsetLeft + sheet.offsetWidth / 2 - TAB_WIDTH / 2)
  const top =
    edge === 'bottom'
      ? sheet.offsetTop - TAB_HEIGHT + TAB_OVERLAP
      : sheet.offsetTop + sheet.offsetHeight - TAB_OVERLAP
  return { left, top }
}

/** Follows the sheet as it grows, folds, or the screen turns. */
function usePlace(sheet: RefObject<HTMLElement | null>, edge: SheetEdge): Place | null {
  const [place, setPlace] = useState<Place | null>(null)
  useEffect(() => {
    const node = sheet.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const update = () =>
      setPlace((was) => {
        const next = placeOf(node, edge)
        return was && was.left === next.left && was.top === next.top ? was : next
      })
    const observer = new ResizeObserver(update)
    observer.observe(node)
    if (node.offsetParent) observer.observe(node.offsetParent)
    update()
    return () => observer.disconnect()
  }, [sheet, edge])
  return place
}

/**
 * The drawer tab of a phone sheet: a small tab on the sheet's edge facing the map, with grip lines, that opens or
 * folds the sheet by finger or mouse. Dragged, the sheet follows it and settles open or folded on release
 * (`settle`); tapped, it toggles like the chevron. It repeats the chevron button for a pointer, so it is hidden from
 * assistive technology and the keyboard, which keep that one button.
 */
export function SheetTab({ edge, sheet, body, reduced, setReduced, onDragHeight }: SheetTabProps) {
  const place = usePlace(sheet, edge)
  const [held, setHeld] = useState(false)
  const drag = useRef<{
    y: number
    startReduced: boolean
    startHeight: number
    min: number
  } | null>(null)

  if (!place) return null

  const release = (dy: number | null) => {
    const start = drag.current
    drag.current = null
    setHeld(false)
    if (!start) return
    onDragHeight(null)
    // a cancelled drag (the browser took the pointer) puts the sheet back as it was
    setReduced(
      dy === null ? start.startReduced : settle(edge, start.startReduced, dy) === 'reduced',
    )
  }

  return (
    <div
      data-sheet-tab={edge}
      data-held={held || undefined}
      aria-hidden="true"
      style={{ left: place.left, top: place.top, width: TAB_WIDTH, height: TAB_HEIGHT }}
      className="absolute z-40 cursor-grab touch-none select-none active:cursor-grabbing"
      onPointerDown={(event) => {
        if (event.button !== 0 || !sheet.current) return
        event.currentTarget.setPointerCapture?.(event.pointerId)
        const startHeight = sheet.current.offsetHeight
        const open = reduced ? 0 : (body.current?.offsetHeight ?? 0)
        drag.current = {
          y: event.clientY,
          startReduced: reduced,
          startHeight,
          min: startHeight - open,
        }
        setHeld(true)
      }}
      onPointerMove={(event) => {
        const start = drag.current
        if (!start) return
        const dy = event.clientY - start.y
        if (isTap(dy)) return
        // a folded sheet shows its body as soon as it is pulled, and grows with the tab
        if (reduced) setReduced(false)
        onDragHeight(dragHeight(edge, start.startHeight, dy, start.min))
      }}
      onPointerUp={(event) => release(drag.current ? event.clientY - drag.current.y : 0)}
      onPointerCancel={() => release(null)}
    >
      <span />
      <span />
      <span />
    </div>
  )
}
