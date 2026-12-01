'use client'

import { ChevronDown, ChevronUp, GripHorizontal, GripVertical, X } from 'lucide-react'
import React, { useEffect, useRef, useState } from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'

import { GLASS_SURFACE as GLASS } from '@/platform/ui/glassSurface'
import { clampFrame, MAX_PANEL_WIDTH, MIN_PANEL_WIDTH, type PanelFrame } from './panelFrame'
import { usePanelFold } from './usePanelFold'
import { DESKTOP_QUERY, useMediaQuery } from './useMediaQuery'
import { COARSE_ICON } from './touch'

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
  /** The panel folds (`usePanelFold`) when the keys below change: it needs the room (a crowded screen) */
  foldable?: boolean
  /** A change folds the panel at once, moving the focus to its expand button if it was inside (a pick) */
  foldKey?: string
  /** A change folds the panel once the reader leaves it (a switch turned inside it) */
  foldOnLeaveKey?: string
  /** Starts reduced to its title bar, where open it would hide too much of the map; read once, on arrival */
  startReduced?: boolean
  /** Shown under the title bar even when the panel is reduced: what is needed at once, like the search */
  summary?: React.ReactNode
  /** Space kept free below a floating panel, so it never covers what sits at the bottom (the overview map) */
  reserveBottom?: string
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

  // Once, on arrival: a panel that would cover too much starts out of the way (the media query is known by then)
  useEffect(() => {
    if (arrived.current) return
    arrived.current = true
    if (props.startReduced) setReduced(true)
  }, [props.startReduced])

  // reduced when something else needs the room, and folded again as what needs it changes (`usePanelFold`)
  useEffect(() => {
    if (props.autoReduce) setReduced(true)
  }, [props.autoReduce])
  const section = useRef<HTMLElement>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  usePanelFold(section, expandButton, () => setReduced(true), {
    foldable: props.foldable ?? false,
    foldKey: props.foldKey,
    foldOnLeaveKey: props.foldOnLeaveKey,
  })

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
      ref={section}
      aria-label={label}
      data-sheet={floating ? undefined : sheet}
      data-map-overlay
      data-reduced={reduced}
      style={
        floating
          ? {
              left: frame.x,
              top: frame.y,
              width: frame.width,
              maxHeight: `calc(100% - ${frame.y}px - ${props.reserveBottom ?? '0.5rem'})`,
            }
          : undefined
      }
      className={cn(
        // in front while in use (its search list over the other sheet on a phone)
        'absolute z-30 flex min-h-0 flex-col overflow-hidden focus-within:z-40',
        GLASS,
        floating
          ? cn('rounded-2xl', reduced && 'h-auto')
          : cn(
              'inset-x-2 rounded-2xl',
              sheet === 'top' ? 'top-2' : 'bottom-2',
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
          'flex shrink-0 items-center gap-2 py-2 pr-2 pl-4',
          floating && 'cursor-grab touch-none active:cursor-grabbing',
        )}
      >
        <h2 className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold text-foreground">
          {title}
        </h2>
        {floating ? (
          <GripHorizontal aria-hidden="true" className="size-4 shrink-0 text-muted-foreground/70" />
        ) : null}
        <Button
          ref={expandButton}
          variant="ghost"
          size="icon-sm"
          className={COARSE_ICON}
          aria-label={reduced ? `Expand ${label}` : `Reduce ${label}`}
          aria-expanded={!reduced}
          onClick={() => setReduced((r) => !r)}
        >
          {reduced ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={COARSE_ICON}
          aria-label={`Close ${label}`}
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      {props.summary && !(props.autoReduce && reduced) ? (
        <div className="shrink-0 px-4 pt-1 pb-3">{props.summary}</div>
      ) : null}
      <div
        hidden={reduced}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-border/50"
      >
        {children}
      </div>
      {floating && !reduced ? (
        // a finger's resize grip sits in a strip of its own at the foot, never over a row
        <div data-grip-strip className="hidden shrink-0 pointer-coarse:block pointer-coarse:h-11" />
      ) : null}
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
            'absolute inset-y-0 flex w-2 cursor-col-resize touch-none items-center justify-center bg-transparent text-muted-foreground hover:bg-primary/30 focus-visible:bg-primary/40 focus-visible:outline-2 focus-visible:outline-ring',
            // a finger gets a 44 px grip at the bottom corner instead of a thin edge
            'pointer-coarse:top-auto pointer-coarse:bottom-0 pointer-coarse:size-11',
            resizeFrom === 'right' ? 'right-0' : 'left-0',
          )}
        >
          <GripVertical aria-hidden="true" className="hidden size-4 pointer-coarse:block" />
        </div>
      ) : null}
    </section>
  )
}
