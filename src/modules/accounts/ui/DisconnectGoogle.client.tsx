'use client'

import { Unlink } from 'lucide-react'
import { useRouter } from 'next/navigation'
import React, { useEffect, useRef, useState } from 'react'

import { message } from '@/platform/lib'
import { Alert, Button } from '@/platform/ui'
import { ButtonRow } from '@/platform/ui/ButtonRow'
import { Dialog } from '@/platform/ui/Dialog.client'
import { Text } from '@/platform/ui/Text'

import { disconnectGoogle } from '../actions'
import { googleCardPath } from '../domain/googleLink'
import {
  toDisconnectGoogleNotice,
  type DisconnectGoogleOutcome,
  type LinkNotice,
} from './googleLinkMessages'
import { LogInAgainButton } from './LogInAgainButton.client'

/**
 * Sends the disconnect and turns every way it can end into one outcome; nothing the server says is
 * passed on as text. A request that gets no answer is `offline`.
 */
async function disconnectOnce(): Promise<'disconnected' | DisconnectGoogleOutcome> {
  try {
    const result = await disconnectGoogle()
    return result.ok ? 'disconnected' : result.failure
  } catch {
    return 'offline'
  }
}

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
  const noticeBox = useRef<HTMLDivElement>(null)

  // A new message takes focus: the dialog that had it has closed
  useEffect(() => {
    if (notice) noticeBox.current?.focus()
  }, [notice])

  const confirm = async () => {
    setBusy(true)
    const outcome = await disconnectOnce()
    if (outcome === 'disconnected') {
      router.replace(googleCardPath('disconnected'), { scroll: false })
      router.refresh()
      return
    }
    setBusy(false)
    setOpen(false)
    setNotice(toDisconnectGoogleNotice(outcome))
  }

  return (
    <div className="space-y-4">
      {notice && (
        <div ref={noticeBox} tabIndex={-1} className="space-y-4 outline-none">
          <Alert tone={notice.tone}>{notice.text}</Alert>
          {notice.logInAgain && (
            <LogInAgainButton onFailed={() => setNotice(toDisconnectGoogleNotice('offline'))} />
          )}
        </div>
      )}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (busy) return
          if (next) setNotice(null)
          setOpen(next)
        }}
        title={message('accounts.google.disconnectTitle')}
        placement="center"
        className="max-w-md"
        trigger={
          <Button variant="secondary" fullWidth="mobile" iconStart={<Unlink aria-hidden />}>
            Disconnect Google
          </Button>
        }
      >
        <div className="space-y-4 p-6">
          <Text variant="small">{message('accounts.google.disconnectConfirm')}</Text>
          <ButtonRow align="end">
            <Button variant="secondary" loading={busy} onClick={confirm}>
              Disconnect Google
            </Button>
            <Button disabled={busy} onClick={() => setOpen(false)}>
              Keep it
            </Button>
          </ButtonRow>
        </div>
      </Dialog>
    </div>
  )
}
