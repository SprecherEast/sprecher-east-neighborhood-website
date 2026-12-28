'use client'

import * as RadixDialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import React from 'react'

import { cn } from '@/platform/ui/cn'

import { Button } from './Button'

export type DialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Names the dialog for screen readers; `hideTitle` keeps it off screen */
  title: string
  hideTitle?: boolean
  /** The button that opens it; focus returns there when the dialog closes */
  trigger?: React.ReactNode
  /** What the close button says to screen readers */
  closeLabel?: string
  /** Shown left of the close button in the sheet's top bar: the site logo for the menu */
  start?: React.ReactNode
  /** `sheet` fills the screen (the default); `center` is a panel over the page, for reading one thing (#946);
   *  `drawer` slides in from the left edge and leaves the page in view beside it, for a menu (#1531) */
  placement?: 'sheet' | 'center' | 'drawer'
  /**
   * Called as it closes, before focus goes back to the trigger; call `preventDefault()` on the event to move focus
   * elsewhere (to the part of the page a followed link leads to, say)
   */
  onCloseFocus?: (event: Event) => void
  /** Classes for the panel: the mobile menu sets `lg:hidden` */
  className?: string
  children: React.ReactNode
}

/** How each placement looks: the layer over the page, the panel, and the panel's top bar */
const LOOKS = {
  sheet: { overlay: 'bg-background', panel: 'inset-0 bg-background', bar: 'py-4 container' },
  center: {
    overlay: 'bg-scrim/60',
    panel:
      'top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-card shadow-lg',
    bar: 'py-4 px-6',
  },
  drawer: {
    overlay: 'bg-scrim/60',
    panel:
      'inset-y-0 left-0 w-[min(20rem,calc(100%-3rem))] border-r border-border bg-background shadow-lg duration-200 slide-in-from-left slide-out-to-left motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=open]:animate-in',
    // As tall as the site header it opens over, so the two line up
    bar: 'h-[calc(var(--header-height)-1px)] px-4',
  },
} as const

/** A panel over the page that waits for a visitor to read it or answer, then closes. */
/*
 * Its placements (#437, docs/ui/component-set.md): `sheet` fills the screen, with a top bar the
 * height of the site header: `start` on the left and the close button where the menu button was. Radix Dialog gives the behavior: focus moves in and is trapped,
 * Escape and an outside click close it, the page behind is hidden from assistive tech and doesn't
 * scroll, and focus goes back to the trigger. `placement="center"` is a panel over a dimmed page
 * instead (#946), and `placement="drawer"` a panel that slides in from the left over one (#1531).
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  hideTitle = false,
  trigger,
  closeLabel = 'Close',
  start,
  placement = 'sheet',
  onCloseFocus,
  className,
  children,
}: DialogProps) {
  const look = LOOKS[placement]
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>}
      <RadixDialog.Portal>
        {/* Radix locks the page's scroll from the overlay, so the sheet always has one */}
        <RadixDialog.Overlay className={cn('fixed inset-0 z-50', look.overlay)} />
        <RadixDialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={onCloseFocus}
          className={cn(
            'fixed z-50 overflow-y-auto overscroll-contain focus:outline-none',
            look.panel,
            className,
          )}
        >
          <div className="border-b border-border">
            <div className={cn('flex items-center justify-between gap-4', look.bar)}>
              {start}
              <RadixDialog.Title
                className={cn('text-lg font-semibold text-foreground', hideTitle && 'sr-only')}
              >
                {title}
              </RadixDialog.Title>
              <RadixDialog.Close asChild>
                <Button variant="ghost" size="icon" className="ml-auto" aria-label={closeLabel}>
                  <X aria-hidden="true" />
                </Button>
              </RadixDialog.Close>
            </div>
          </div>
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
