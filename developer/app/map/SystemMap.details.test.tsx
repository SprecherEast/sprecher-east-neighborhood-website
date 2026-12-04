// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { installMapEnvironment, show } from './systemMap.testkit'

vi.mock('next/dynamic', () => import('./graphStandIn'))

installMapEnvironment()

async function open() {
  show()
  const list = within(screen.getByRole('list', { name: 'Drawn nodes', hidden: true }))
  await userEvent.setup().click(list.getByRole('button', { name: 'Events', hidden: true }))
  return screen.getByRole('region', { name: 'Details' })
}

describe('the details panel, inside, to the agreed spec', () => {
  it('has a 19 px title, 10.5 px uppercase pills and 12 px action buttons 9 by 5 px in', async () => {
    const panel = await open()
    const title = within(panel).getByRole('heading', { name: 'Events' })
    expect(title.innerHTML).toContain('text-[19px]')
    expect(title.innerHTML).toContain('font-[650]')
    const pill = panel.querySelector('header li span, header li a, header li button') as HTMLElement
    expect(pill.className).toContain('text-[10.5px]')
    expect(pill.className).toContain('uppercase')
    const action = within(panel).getByRole('button', { name: 'Center' })
    expect(action.className).toContain('text-xs')
    expect(action.className).toContain('px-[9px]')
    expect(action.className).toContain('py-[5px]')
  })

  it('has a body 18 px in at the sides, 12 px down and 18 px up, and a 28 px close button on a faint fill', async () => {
    const panel = await open()
    expect(panel.innerHTML).toContain('px-[18px] pt-3 pb-[18px]')
    const close = within(panel).getByRole('button', { name: 'Close Details' })
    expect(close.className).toContain('size-7')
    expect(close.className).toContain('rounded-lg')
    expect(close.className).toContain('bg-foreground/6')
  })
})
