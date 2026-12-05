'use client'

import React from 'react'

import { Button } from '@/platform/ui'
import { ButtonRow } from '@/platform/ui/ButtonRow'
import { Dialog } from '@/platform/ui/Dialog.client'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** The button that opens it, so focus moves in and comes back to it on close */
  trigger: React.ReactNode
  /** What the confirm button says and does, like "Remove passkey" */
  confirmLabel: string
  /** While the action runs: the confirm button spins and "Keep it" is off */
  busy: boolean
  onConfirm: () => void
  /** What the change does, above the buttons */
  children: React.ReactNode
}

/**
 * The dialog that asks before a change on `/account` that takes a way of logging in away: removing
 * a passkey (#1316) and disconnecting Google (#1353). It holds the UI kit's Dialog, the body, and
 * the two buttons: the change, and "Keep it", which closes it. Escape and closing while busy are
 * the caller's to refuse, through `onOpenChange`.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  trigger,
  confirmLabel,
  busy,
  onConfirm,
  children,
}: Props) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      placement="center"
      className="max-w-md"
      trigger={trigger}
    >
      <div className="space-y-4 p-6">
        {children}
        <ButtonRow align="end">
          <Button variant="secondary" loading={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
          <Button disabled={busy} onClick={() => onOpenChange(false)}>
            Keep it
          </Button>
        </ButtonRow>
      </div>
    </Dialog>
  )
}
