'use client'

import { ChevronDown, ChevronUp, GripHorizontal, X } from 'lucide-react'
import React, { useEffect, useRef, useState } from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'

import { clampFrame, MAX_PANEL_WIDTH, MIN_PANEL_WIDTH, type PanelFrame } from './panelFrame'
import { DESKTOP_QUERY, useMediaQuery } from './useMediaQuery'

export type FloatingPanelProps = {
  /** The panel's heading */
  title: React.ReactNode
  /** Names the panel for screen readers and its buttons */
  label: string
  /** Where it starts on a screen wide enough to float it */
  initial: PanelFrame
  /** Which edge holds the resize handle: the one facing the middle of the map */
  resizeFrom: 'left' | 'right'
  /** Below the tablet width it becomes a sheet at this edge of the screen */
  sheet: 'top' | 'bottom'
  onClose: () => void
  /** The map's element, which the panel stays inside */
  container: React.RefObject<HTMLElement | null>
  /** True when something else needs the room: a phone's controls sheet shrinks to its title bar while details show */
  autoReduce?: boolean
  /** Starts reduced to its title bar on a phone, where an open sheet would hide the map */
  startReducedOnPhone?: boolean
  className?: string
  children: React.ReactNode
}

const STEP = 24

/** The map's size and place on the page, which a panel stays inside. */
function boundsOf(container: React.RefObject<HTMLElement | null>) {
  const rect = container.current?.getBoundingClientRect()
  return {
    width: rect?.width ?? 1280,
    height: rect?.height ?? 800,
    left: rect?.left ?? 0,
    top: rect?.top ?? 0,
  }
}

/**
 * A panel over the map that can be dragged by its title bar, resized by its inner edge (by pointer or by the arrow
 * keys on the handle), reduced to its title bar and closed. On a phone it is a sheet along the top or the bottom
 * edge instead: it can still be reduced and closed. The surface is the theme's card colour, translucent over the
 * canvas with a blurred backdrop.
 */
export function FloatingPanel(props: FloatingPanelProps) {
  const { title, label, initial, resizeFrom, sheet, onClose, container, className, children } =
    props
  const floating = useMediaQuery(DESKTOP_QUERY)
  const [frame, setFrame] = useState<PanelFrame>(initial)
  const [reduced, setReduced] = useState(false)
  const arrived = useRef(false)
  const drag = useRef<{ dx: number; dy: number } | null>(null)
  const size = useRef<{ startX: number; width: number; x: number } | null>(null)

  // Once, on arrival: a phone's controls start out of the way (the media query is known by then)
  useEffect(() => {
    if (arrived.current) return
    arrived.current = true
    if (props.startReducedOnPhone && !floating) setReduced(true)
  }, [props.startReducedOnPhone, floating])

  useEffect(() => {
    if (props.autoReduce) setReduced(true)
  }, [props.autoReduce])

  // A window made smaller keeps the panel in reach
  useEffect(() => {
    if (!floating) return
    const keep = () => setFrame((f) => clampFrame(f, boundsOf(container)))
    window.addEventListener('resize', keep)
    keep()
    return () => window.removeEventListener('resize', keep)
  }, [floating, container])

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!floating || (e.target as HTMLElement).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const b = boundsOf(container)
    drag.current = { dx: e.clientX - b.left - frame.x, dy: e.clientY - b.top - frame.y }
  }
  const moveDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = drag.current
    if (!start) return
    const b = boundsOf(container)
    setFrame((f) =>
      clampFrame({ ...f, x: e.clientX - b.left - start.dx, y: e.clientY - b.top - start.dy }, b),
    )
  }

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    size.current = { startX: e.clientX, width: frame.width, x: frame.x }
  }
  const moveResize = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = size.current
    if (!start) return
    const delta = e.clientX - start.startX
    const b = boundsOf(container)
    setFrame(
      resizeFrom === 'right'
        ? clampFrame({ ...frame, width: start.width + delta }, b)
        : clampFrame({ ...frame, width: start.width - delta, x: start.x + delta }, b),
    )
  }
  const keyResize = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const toward = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (toward === 0) return
    e.preventDefault()
    const grow = (resizeFrom === 'right' ? 1 : -1) * toward
    const b = boundsOf(container)
    setFrame((f) =>
      clampFrame(
        { ...f, width: f.width + grow * STEP, x: resizeFrom === 'right' ? f.x : f.x - grow * STEP },
        b,
      ),
    )
  }

  return (
    <section
      aria-label={label}
      style={
        floating
          ? {
              left: frame.x,
              top: frame.y,
              width: frame.width,
              maxHeight: `calc(100% - ${frame.y}px - 0.5rem)`,
            }
          : undefined
      }
      className={cn(
        'absolute z-30 flex min-h-0 flex-col overflow-hidden border border-border bg-card/90 text-card-foreground shadow-xl backdrop-blur-md',
        floating
          ? cn('rounded-xl', reduced && 'h-auto')
          : cn(
              'inset-x-0 w-full rounded-none',
              sheet === 'top' ? 'top-0 border-x-0 border-t-0' : 'bottom-0 border-x-0 border-b-0',
              reduced ? 'h-auto' : 'max-h-[58%]',
            ),
        className,
      )}
    >
      <div
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        className={cn(
          'flex shrink-0 items-center gap-2 border-b border-border/70 py-1.5 pr-1.5 pl-3',
          floating && 'cursor-grab touch-none active:cursor-grabbing',
        )}
      >
        {floating ? (
          <GripHorizontal aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        ) : null}
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{title}</h2>
        <Button
          variant="ghost"
          size="icon-sm"
          className="max-sm:size-11"
          aria-label={reduced ? `Expand ${label}` : `Reduce ${label}`}
          aria-expanded={!reduced}
          onClick={() => setReduced((r) => !r)}
        >
          {reduced ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="max-sm:size-11"
          aria-label={`Close ${label}`}
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      <div hidden={reduced} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {children}
      </div>
      {floating && !reduced ? (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={`Resize ${label}`}
          aria-valuemin={MIN_PANEL_WIDTH}
          aria-valuemax={MAX_PANEL_WIDTH}
          aria-valuenow={frame.width}
          tabIndex={0}
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={() => (size.current = null)}
          onPointerCancel={() => (size.current = null)}
          onKeyDown={keyResize}
          className={cn(
            'absolute inset-y-0 w-2 cursor-col-resize touch-none bg-transparent hover:bg-primary/30 focus-visible:bg-primary/40 focus-visible:outline-2 focus-visible:outline-ring',
            resizeFrom === 'right' ? 'right-0' : 'left-0',
          )}
        />
      ) : null}
    </section>
  )
}
