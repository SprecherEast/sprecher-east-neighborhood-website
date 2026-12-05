// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectAccessible } from '@/platform/ui/testing/expectAccessible'
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(cleanup)

import { Breadcrumb, foldCrumbs } from './Breadcrumb'
import { buildClusters } from './clusters'
import { buildHierarchy } from './domains'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'
import type { MapState } from './useMapState'

describe('foldCrumbs', () => {
  it('shows a short trail whole, and folds the middle of a long one, keeping the first and the current step', () => {
    expect(foldCrumbs(['a', 'b', 'c'])).toEqual({ first: ['a', 'b'], folded: [], last: 'c' })
    expect(foldCrumbs(['a', 'b', 'c', 'd'])).toEqual({
      first: ['a'],
      folded: ['b', 'c'],
      last: 'd',
    })
    expect(foldCrumbs(['a'])).toEqual({ first: [], folded: [], last: 'a' })
  })
})

describe('the floating breadcrumb of a four-step trail', () => {
  const model = buildModel(FIXTURE_GRAPH)
  const clusters = buildClusters(model)
  const tree = buildHierarchy(model, clusters)
  const state = (over: Partial<MapState> = {}) =>
    ({
      model,
      clusters,
      tree,
      selected: indexIn(model, 'decision:0001'),
      picked: null,
      open: new Set<string>(),
      select: vi.fn(),
      setPicked: vi.fn(),
      setDetailsOpen: vi.fn(),
      view: { current: null },
      ...over,
    }) as unknown as MapState

  it('shows the first and the current step whole, and the middle ones behind a "…" button that opens them', async () => {
    const m = state()
    const { container } = render(<Breadcrumb m={m} placement="floating" />)
    const nav = screen.getByRole('navigation', { name: 'Where you are on the map' })
    expect(within(nav).getByRole('button', { name: 'Sprecher East' })).toBeTruthy()
    expect(within(nav).getByRole('button', { name: 'First decision' })).toBeTruthy()
    expect(within(nav).queryByRole('button', { name: 'Governance' })).toBeNull()
    const more = within(nav).getByRole('button', {
      name: /Show 2 more steps: Governance, Decision records/,
    })
    expect(more.getAttribute('aria-expanded')).toBe('false')
    const user = userEvent.setup()
    await user.click(more)
    expect(more.getAttribute('aria-expanded')).toBe('true')
    const list = screen.getByRole('dialog', { name: 'More steps' })
    expect(
      within(list)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Governance', 'Decision records'])
    await expectAccessible(container)
    await user.click(within(list).getByRole('button', { name: 'Governance' }))
    expect(m.setPicked).toHaveBeenCalledWith('m:governance')
    expect(screen.queryByRole('dialog', { name: 'More steps' })).toBeNull()
  })

  it('opens from the keyboard and closes on Escape, focus back on the "…" button', async () => {
    render(<Breadcrumb m={state()} placement="floating" />)
    const user = userEvent.setup()
    const more = screen.getByRole('button', { name: /Show 2 more steps/ })
    more.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('dialog', { name: 'More steps' })).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'More steps' })).toBeNull()
    expect(document.activeElement).toBe(more)
  })

  it('shows every step on a phone, inline, where the steps wrap', () => {
    render(<Breadcrumb m={state()} placement="inline" />)
    expect(screen.getByRole('button', { name: 'Governance' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /more steps/ })).toBeNull()
  })
})
