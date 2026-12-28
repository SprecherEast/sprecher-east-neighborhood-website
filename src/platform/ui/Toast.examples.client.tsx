'use client'

import { useState } from 'react'

import { Button } from './Button'
import { defineExample } from './example'
import { Toast, type ToastProps } from './Toast.client'

/** Nothing shows until the button is pressed; the toast then goes as its ending says. */
function ShowToast({ roomy, ...props }: Omit<ToastProps, 'onDismiss'> & { roomy?: boolean }) {
  const [shown, setShown] = useState(false)
  return (
    <div
      className={
        roomy ? 'relative flex min-h-36 items-end justify-center' : 'relative flex justify-center'
      }
    >
      <Button variant="secondary" onClick={() => setShown(true)}>
        Show the notice
      </Button>
      {shown && <Toast {...props} onDismiss={() => setShown(false)} />}
    </div>
  )
}

export const Default = defineExample({
  purpose: 'A short notice at the bottom of the screen that fades after a few seconds',
  render: () => <ShowToast message="Saved. Your choices are up to date." />,
})

export const Endings = defineExample({
  purpose: 'Fades by itself, stays until closed, or stays until accepted',
  settings: {
    ending: { kind: 'choice', options: ['fade', 'close', 'accept'], default: 'close' },
  },
  render: ({ ending }) => (
    <ShowToast key={ending} ending={ending} message="Times can change. Check before you go." />
  ),
})

export const Tones = defineExample({
  purpose: "A tone gives it the message box's colors and icon",
  settings: {
    tone: { kind: 'choice', options: ['info', 'success', 'warning', 'error'], default: 'success' },
  },
  render: ({ tone }) => (
    <ShowToast key={tone} tone={tone} title="Heads up" message="Here's a short note for you." />
  ),
})

export const Placements = defineExample({
  purpose: 'Where it sits: on the screen, or on or above the panel it is about',
  settings: {
    placement: {
      kind: 'choice',
      options: ['screen', 'above', 'panel', 'floor'],
      default: 'panel',
    },
  },
  render: ({ placement }) => (
    <ShowToast roomy key={placement} placement={placement} message="This is an estimate." />
  ),
})
