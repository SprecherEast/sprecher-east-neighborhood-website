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

// `Record`s over the toast's choices: one added to `Toast` fails the type-check until it has words
const ENDINGS: Record<NonNullable<ToastProps['ending']>, string> = {
  fade: 'Saved. This note goes by itself.',
  close: 'Times can change. Close this when you have read it.',
  accept: 'Times can change. Please check before you go.',
}
const TONES: Record<NonNullable<ToastProps['tone']>, string> = {
  info: "We're checking the new date.",
  success: 'Thanks. Your note is in.',
  warning: 'Paths can be icy this week.',
  error: "That didn't go through. Please try again.",
}
const PLACEMENTS: Record<NonNullable<ToastProps['placement']>, string> = {
  screen: 'At the bottom of the screen.',
  above: 'Just above this panel.',
  panel: 'On this panel.',
  floor: 'Low on the screen.',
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
  render: ({ ending }) => <ShowToast key={ending} ending={ending} message={ENDINGS[ending]} />,
})

export const Tones = defineExample({
  purpose: "A tone gives it the message box's colors and icon",
  settings: {
    tone: { kind: 'choice', options: ['info', 'success', 'warning', 'error'], default: 'success' },
  },
  render: ({ tone }) => <ShowToast key={tone} tone={tone} title="Heads up" message={TONES[tone]} />,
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
    <ShowToast roomy key={placement} placement={placement} message={PLACEMENTS[placement]} />
  ),
})
