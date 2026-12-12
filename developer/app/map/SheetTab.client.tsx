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
  /** The press being followed: its pointer, where it started, and whether it has moved past the tap slop */
  const drag = useRef<{
    id: number
    y: number
    moved: boolean
    startReduced: boolean
    startHeight: number
    min: number
  } | null>(null)

  if (!place) return null

  /** Ends the press: `dy` from where it started, or `null` when it was cancelled (the browser took the pointer). */
  const release = (dy: number | null) => {
    const start = drag.current
    drag.current = null
    setHeld(false)
    if (!start) return
    onDragHeight(null)
    // a cancelled press puts the sheet back as it was
    setReduced(
      dy === null
        ? start.startReduced
        : settle(edge, start.startReduced, dy, start.moved) === 'reduced',
    )
  }
  /** The press this event belongs to, and none for another finger or after the press ended. */
  const pressOf = (pointerId: number) =>
    drag.current && drag.current.id === pointerId ? drag.current : null

  return (
    <div
      data-sheet-tab={edge}
      data-held={held || undefined}
      aria-hidden="true"
      style={{ left: place.left, top: place.top, width: TAB_WIDTH, height: TAB_HEIGHT }}
      className="absolute z-40 cursor-grab touch-none select-none active:cursor-grabbing"
      onPointerDown={(event) => {
        // the main button only, and one pointer at a time: a second finger on the tab is ignored
        if (event.button !== 0 || drag.current || !sheet.current) return
        event.currentTarget.setPointerCapture?.(event.pointerId)
        const startHeight = sheet.current.offsetHeight
        const open = reduced ? 0 : (body.current?.offsetHeight ?? 0)
        drag.current = {
          id: event.pointerId,
          y: event.clientY,
          moved: false,
          startReduced: reduced,
          startHeight,
          min: startHeight - open,
        }
        setHeld(true)
      }}
      onPointerMove={(event) => {
        const start = pressOf(event.pointerId)
        if (!start) return
        const dy = event.clientY - start.y
        if (!start.moved && isTap(dy)) return
        start.moved = true
        // a folded sheet shows its body as soon as it is pulled, and grows with the tab
        if (reduced) setReduced(false)
        onDragHeight(dragHeight(edge, start.startHeight, dy, start.min))
      }}
      onPointerUp={(event) => {
        const start = pressOf(event.pointerId)
        if (start) release(event.clientY - start.y)
      }}
      onPointerCancel={(event) => {
        if (pressOf(event.pointerId)) release(null)
      }}
      onLostPointerCapture={(event) => {
        // released outside the window, or the capture was taken away: put the sheet back
        if (pressOf(event.pointerId)) release(null)
      }}
    >
      <span />
      <span />
      <span />
    </div>
  )
}
