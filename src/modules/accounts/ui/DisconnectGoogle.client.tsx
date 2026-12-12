'use client'

import { Unlink } from 'lucide-react'
import { useRouter } from 'next/navigation'
import React, { useState } from 'react'

import { message } from '@/platform/lib'
import { Button } from '@/platform/ui'
import { Text } from '@/platform/ui/Text'

import { disconnectGoogle } from '../actions'
import { googleCardPath } from '../domain/googleLink'
import { accountActionOutcome } from './accountActionOutcome'
import { AccountNotice } from './AccountNotice.client'
import { ConfirmDialog } from './ConfirmDialog.client'
import {
  LINK_RESULT_NOTICES,
  toDisconnectGoogleNotice,
  type DisconnectGoogleOutcome,
  type LinkNotice,
} from './googleLinkMessages'

/** Sends the disconnect and names how it ended. */
const disconnectOnce = (): Promise<'disconnected' | DisconnectGoogleOutcome> =>
  accountActionOutcome(disconnectGoogle, 'disconnected')

/**
 * "Disconnect Google" on the Google card of /account (#1353, decision 0020), asking first in a
 * dialog, like removing a passkey. Nothing is sent but the click: the server takes the account
 * from the session and wants a recent sign-in. Once it's done the page reloads with
 * `?social=disconnected`, so the card itself shows "Connect Google" again and says it worked. A
 * failure stays here, and an old sign-in gets the card's "Log in again".
 */
export function DisconnectGoogle() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<LinkNotice | null>(null)

  const confirm = async () => {
    setBusy(true)
    const outcome = await disconnectOnce()
    setBusy(false)
    setOpen(false)
    if (outcome !== 'disconnected') {
      setNotice(toDisconnectGoogleNotice(outcome))
      return
    }
    // Say it worked here too, so a reload that never finishes leaves no spinning dialog
    setNotice(LINK_RESULT_NOTICES.disconnected)
    router.replace(googleCardPath('disconnected'), { scroll: false })
    router.refresh()
  }

  return (
    <div className="space-y-4">
      {notice && (
        <AccountNotice
          notice={notice}
          onLogInAgainFailed={() => setNotice(toDisconnectGoogleNotice('offline'))}
        />
      )}
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          if (busy) return
          if (next) setNotice(null)
          setOpen(next)
        }}
        title={message('accounts.google.disconnectTitle')}
        confirmLabel="Disconnect Google"
        busy={busy}
        onConfirm={confirm}
        trigger={
          <Button variant="secondary" fullWidth="mobile" iconStart={<Unlink aria-hidden />}>
            Disconnect Google
          </Button>
        }
      >
        <Text variant="small">{message('accounts.google.disconnectConfirm')}</Text>
      </ConfirmDialog>
    </div>
  )
}
