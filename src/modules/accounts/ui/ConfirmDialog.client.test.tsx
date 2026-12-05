// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React, { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Button } from '@/platform/ui'
import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { ConfirmDialog } from './ConfirmDialog.client'

afterEach(cleanup)

function Harness({
  busy = false,
  onConfirm = vi.fn(),
}: {
  busy?: boolean
  onConfirm?: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title="Remove it?"
      confirmLabel="Remove it"
      busy={busy}
      onConfirm={onConfirm}
      trigger={<Button>Open</Button>}
    >
      <p>It goes for good.</p>
    </ConfirmDialog>
  )
}

describe('ConfirmDialog', () => {
  it('asks with the title and body, and confirms with its own label', async () => {
    const onConfirm = vi.fn()
    render(<Harness onConfirm={onConfirm} />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove it?' })
    expect(screen.getByText('It goes for good.')).toBeTruthy()
    await expectAccessible(dialog)
    await userEvent.click(screen.getByRole('button', { name: 'Remove it' }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('"Keep it" closes it and gives focus back to the button that opened it', async () => {
    render(<Harness />)
    const open = screen.getByRole('button', { name: 'Open' })
    await userEvent.click(open)
    await userEvent.click(await screen.findByRole('button', { name: 'Keep it' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(open)
  })

  it('turns "Keep it" off while the change runs', async () => {
    render(<Harness busy />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    const keep = await screen.findByRole('button', { name: 'Keep it' })
    expect((keep as HTMLButtonElement).disabled).toBe(true)
  })
})
