'use client'

import React, { useCallback, useState } from 'react'

import { Toast } from '@/platform/ui/Toast.client'

/** How long the notice of a pin or an unpin stays, in ms. */
export const PIN_TOAST_MS = 2600

type Shown = { key: number; text: string }

/**
 * The short notice a right-click on a part gives: "Pinned <name>" or "Unpinned <name>", bottom centre, rising in and
 * gone after `PIN_TOAST_MS`. It is the kit's toast, which announces itself politely to screen readers.
 */
export function usePinToast() {
  const [shown, setShown] = useState<Shown | null>(null)
  const announce = useCallback((name: string, pinned: boolean) => {
    setShown((last) => ({
      key: (last?.key ?? 0) + 1,
      text: `${pinned ? 'Pinned' : 'Unpinned'} ${name}`,
    }))
  }, [])
  const toast = shown ? (
    <Toast
      key={shown.key}
      message={shown.text}
      ending="fade"
      placement="floor"
      durationMs={PIN_TOAST_MS}
      dismissLabel="Dismiss"
      onDismiss={() => setShown(null)}
    />
  ) : null
  return { announce, toast }
}
