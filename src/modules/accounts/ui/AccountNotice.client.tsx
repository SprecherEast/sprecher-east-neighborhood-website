'use client'

import React, { useEffect, useRef } from 'react'

import { Alert } from '@/platform/ui'

import { LogInAgainButton } from './LogInAgainButton.client'

/** A fixed message on an account card: its tone, its text, and whether it offers "Log in again". */
export type AccountNoticeValue = {
  tone: 'success' | 'info' | 'warning' | 'error'
  text: string
  logInAgain: boolean
}

type Props = {
  notice: AccountNoticeValue
  /** What to show when "Log in again" gets no answer */
  onLogInAgainFailed: () => void
}

/**
 * How a change on `/account` ended, after a dialog closes: removing a passkey (#1316) or
 * disconnecting Google (#1353). Each new message takes focus, since the control that had it may be
 * gone, and an old sign-in gets the shared "Log in again".
 */
export function AccountNotice({ notice, onLogInAgainFailed }: Props) {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    box.current?.focus()
  }, [notice])

  return (
    <div ref={box} tabIndex={-1} className="space-y-4 outline-none">
      <Alert tone={notice.tone}>{notice.text}</Alert>
      {notice.logInAgain && <LogInAgainButton onFailed={onLogInAgainFailed} />}
    </div>
  )
}
