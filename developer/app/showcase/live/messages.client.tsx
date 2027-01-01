'use client'

import { useState } from 'react'

import { Alert } from '@/platform/ui/Alert'
import { Button } from '@/platform/ui/Button'
import { Dialog } from '@/platform/ui/Dialog.client'
import { EmptyState } from '@/platform/ui/EmptyState'
import { Media } from '@/platform/ui/Media'
import { Toast, type ToastProps } from '@/platform/ui/Toast.client'

import map from '../pictures/sprecher-east-map.jpg'
import { groupId } from '../shortList'
import { Playground } from './Playground.client'

const TONES = {
  kind: 'choice',
  label: 'Tone',
  start: 'info',
  options: { info: 'Note', success: 'Success', warning: 'Careful', error: 'Problem' },
} as const

export function LiveAlert() {
  return (
    <Playground
      name="Alert"
      settings={{ tone: TONES, title: { kind: 'switch', label: 'Title', start: true } }}
    >
      {({ tone, title }) => (
        <Alert tone={tone} live={false} className="w-full" title={title && 'Nutcracker storytime'}>
          This event has passed.
        </Alert>
      )}
    </Playground>
  )
}

/** The real toast: it goes away as it does on the site, and a button brings it back */
function SampleToast(look: Pick<ToastProps, 'tone' | 'title' | 'ending'>) {
  const [shown, setShown] = useState(true)
  return (
    <div className="relative flex min-h-28 w-full items-center justify-center">
      {shown ? (
        <Toast
          {...look}
          message="These are the 2027 rates we used. Your real bill may differ."
          placement="panel"
          onDismiss={() => setShown(false)}
        />
      ) : (
        <Button variant="secondary" size="sm" onClick={() => setShown(true)}>
          Show it again
        </Button>
      )}
    </div>
  )
}

export function LiveToast() {
  return (
    <Playground
      name="Toast"
      settings={{
        tone: { ...TONES, start: 'warning' },
        ending: {
          kind: 'choice',
          label: 'Goes away',
          start: 'accept',
          options: { accept: 'Got it', close: 'Close', fade: 'By itself' },
        },
        title: { kind: 'switch', label: 'Title', start: false },
      }}
    >
      {({ tone, ending, title }) => (
        <SampleToast
          key={`${tone}-${ending}-${title}`}
          tone={tone}
          ending={ending}
          title={title && 'Tax bill'}
        />
      )}
    </Playground>
  )
}

function SampleDialog({
  placement,
  hideTitle,
}: {
  placement: 'sheet' | 'center'
  hideTitle: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      placement={placement}
      hideTitle={hideTitle}
      title="Where we are"
      trigger={<Button variant="secondary">Open the map</Button>}
    >
      <Media src={map} alt="Map of Sprecher East" imgClassName="w-full" />
    </Dialog>
  )
}

export function LiveDialog() {
  return (
    <Playground
      name="Dialog"
      settings={{
        placement: {
          kind: 'choice',
          label: 'Size',
          start: 'center',
          options: { center: 'Window', sheet: 'Full screen' },
        },
        title: { kind: 'switch', label: 'Title', start: true },
      }}
    >
      {({ placement, title }) => <SampleDialog placement={placement} hideTitle={!title} />}
    </Playground>
  )
}

export function LiveEmptyState() {
  return (
    <Playground
      name="Empty state"
      settings={{
        look: {
          kind: 'choice',
          label: 'Look',
          start: 'plain',
          options: { plain: 'Plain', boxed: 'In a box' },
        },
        hint: { kind: 'switch', label: 'Hint', start: true },
        button: { kind: 'switch', label: 'Button', start: false },
      }}
    >
      {({ look, hint, button }) => (
        <EmptyState
          variant={look}
          title="No results found."
          description={hint && 'Try different words, or check the spelling.'}
          action={
            button && (
              <Button href={`#${groupId('Messages')}`} size="sm">
                See all news
              </Button>
            )
          }
        />
      )}
    </Playground>
  )
}
