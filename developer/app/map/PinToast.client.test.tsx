// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import React from 'react'
import { describe, expect, it } from 'vitest'

import { PIN_TOAST_MS, usePinToast } from './PinToast.client'

function Probe({ name, pinned }: { name: string; pinned: boolean }) {
  const { announce, toast } = usePinToast()
  return (
    <>
      <button onClick={() => announce(name, pinned)}>go</button>
      {toast}
    </>
  )
}

describe('usePinToast', () => {
  it('shows "Pinned <name>" and "Unpinned <name>" for about 2.6 seconds', () => {
    expect(PIN_TOAST_MS).toBe(2600)
    const { rerender } = render(<Probe name="Accounts" pinned />)
    act(() => screen.getByText('go').click())
    expect(screen.getAllByText('Pinned Accounts').length).toBeGreaterThan(0)
    rerender(<Probe name="Accounts" pinned={false} />)
    act(() => screen.getByText('go').click())
    expect(screen.getAllByText('Unpinned Accounts').length).toBeGreaterThan(0)
  })
})
