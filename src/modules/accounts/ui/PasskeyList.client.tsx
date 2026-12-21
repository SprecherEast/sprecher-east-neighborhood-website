'use client'

import { Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import React, { useState } from 'react'

import { message } from '@/platform/lib'
import { Button } from '@/platform/ui'
import { DateTime } from '@/platform/ui/DateTime'
import { MetaList } from '@/platform/ui/MetaList'
import { Text } from '@/platform/ui/Text'

import { removePasskey } from '../actions'
import type { PasskeyListItem } from '../domain/removePasskey'
import { accountActionOutcome } from './accountActionOutcome'
import { AccountNotice } from './AccountNotice.client'
import { ConfirmDialog } from './ConfirmDialog.client'
import {
  toRemovePasskeyNotice,
  type PasskeyNotice,
  type RemovePasskeyOutcome,
} from './passkeyMessages'

/** Sends the removal of one passkey and names how it ended. */
const removeOne = (passkeyId: PasskeyListItem['id']): Promise<RemovePasskeyOutcome> =>
  accountActionOutcome(() => removePasskey({ passkeyId }), 'removed')

/** A passkey's name as the list and the confirmation show it: bold, and wrapping inside its box. */
function PasskeyName({ label }: { label: string }) {
  return <p className="font-semibold wrap-anywhere text-foreground">{label}</p>
}

type RemoveDialogProps = {
  passkey: PasskeyListItem
  open: boolean
  removing: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}

/**
 * One passkey's "Remove passkey" button and the dialog that asks first. The button is the dialog's
 * own trigger, so focus moves into the dialog and goes back to the button when it closes.
 */
function RemoveDialog({ passkey, open, removing, onOpenChange, onConfirm }: RemoveDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={message('accounts.passkey.removeTitle')}
      confirmLabel="Remove passkey"
      busy={removing}
      onConfirm={onConfirm}
      trigger={
        <Button
          variant="secondary"
          fullWidth="mobile"
          className="whitespace-nowrap"
          aria-label={`Remove passkey: ${passkey.label}`}
          iconStart={<Trash2 aria-hidden />}
        >
          Remove passkey
        </Button>
      }
    >
      <PasskeyName label={passkey.label} />
      <Text variant="small">{message('accounts.passkey.removeConfirm')}</Text>
    </ConfirmDialog>
  )
}

type Props = {
  /** The signed-in account's passkeys, from the page: the account never comes from here */
  passkeys: PasskeyListItem[]
}

/**
 * The passkeys on /account (#1316, decision 0021): each with its name, when it was added and last
 * used, and "Remove passkey", which asks to confirm in a dialog. The list comes from the server
 * page as plain props; a removed row leaves at once and the page refreshes behind it. Only the
 * passkey's id is sent, and the server finds the account from the session. An old sign-in is asked
 * to log in again, like adding one. Shows even where the browser can't make a passkey, so a
 * neighbor can still remove one.
 */
export function PasskeyList({ passkeys }: Props) {
  const router = useRouter()
  const [target, setTarget] = useState<PasskeyListItem | null>(null)
  const [removing, setRemoving] = useState(false)
  const [gone, setGone] = useState<ReadonlySet<PasskeyListItem['id']>>(new Set())
  const [notice, setNotice] = useState<PasskeyNotice | null>(null)
  const items = passkeys.filter(({ id }) => !gone.has(id))

  const confirm = async () => {
    if (!target) return
    setRemoving(true)
    const outcome = await removeOne(target.id)
    setRemoving(false)
    setNotice(toRemovePasskeyNotice(outcome))
    if (outcome === 'removed') {
      setGone((before) => new Set(before).add(target.id))
      router.refresh()
    }
    setTarget(null)
  }

  return (
    <div className="space-y-4">
      {notice && (
        <AccountNotice
          notice={notice}
          onLogInAgainFailed={() => setNotice(toRemovePasskeyNotice('offline'))}
        />
      )}
      {items.length === 0 ? (
        <Text variant="small">{message('accounts.passkey.none')}</Text>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((passkey) => (
            <li
              key={passkey.id}
              className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-2">
                <PasskeyName label={passkey.label} />
                <MetaList
                  items={[
                    { label: 'Added', value: <DateTime value={passkey.addedAt} /> },
                    {
                      label: 'Last used',
                      value: passkey.lastUsedAt ? (
                        <DateTime value={passkey.lastUsedAt} />
                      ) : (
                        'Not used yet'
                      ),
                    },
                  ]}
                />
              </div>
              <div className="sm:shrink-0">
                <RemoveDialog
                  passkey={passkey}
                  open={target?.id === passkey.id}
                  removing={removing}
                  onOpenChange={(open) => {
                    if (open) setNotice(null)
                    if (!open && removing) return
                    setTarget(open ? passkey : null)
                  }}
                  onConfirm={confirm}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <Text variant="small">{message('accounts.passkey.lostDevice')}</Text>
    </div>
  )
}
