// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { installMapEnvironment, show } from './systemMap.testkit'

// jsdom has no canvas or WebGL: the graph is a stand-in that lists what would be drawn
vi.mock('next/dynamic', () => import('./graphStandIn'))

installMapEnvironment()

const drawn = () => within(screen.getByRole('list', { name: 'Drawn nodes', hidden: true }))
const search = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
  await user.type(screen.getByRole('combobox', { name: /Find a part/ }), text)
  await user.click(
    within(screen.getByRole('listbox', { name: 'Search results' })).getAllByRole('option')[0],
  )
}
const section = (name: string) =>
  within(screen.getByRole('region', { name: 'Details' })).getByRole('region', { name })

describe('the system map page: hovering a name in a panel', () => {
  it('lights a part on the map while its name is pointed at in the details, and clears it on leaving', async () => {
    show()
    const user = userEvent.setup()
    await search(user, 'events')
    const hoveredNodes = () =>
      drawn()
        .getAllByRole('button', { hidden: true })
        .filter((b) => b.closest('li')?.getAttribute('data-hovered') === 'true')
        .map((b) => b.textContent)
    // /events is drawn (its area is open); the news part that points at the table is not
    const shownItem = within(section('Used by')).getByText('/events').closest('li') as HTMLElement
    const hiddenItem = within(section('Referenced by'))
      .getByText('posts')
      .closest('li') as HTMLElement
    await user.hover(shownItem)
    expect(hoveredNodes()).toHaveLength(1)
    await user.unhover(shownItem)
    expect(hoveredNodes()).toHaveLength(0)
    // a listed part that is not drawn lights nothing
    await user.hover(hiddenItem)
    expect(hoveredNodes()).toHaveLength(0)
  })
})
