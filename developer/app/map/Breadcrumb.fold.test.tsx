// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { Breadcrumb } from './Breadcrumb'
import { buildClusters } from './clusters'
import { crumbRows, overflows } from './crumbFold'
import { buildHierarchy } from './domains'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'
import type { MapState } from './useMapState'

const step = (id: string) => ({ id, label: id })

describe('crumbRows', () => {
  it('shows every step while there is room, and folds only the middle ones when it is tight', () => {
    const four = ['a', 'b', 'c', 'd'].map(step)
    expect(crumbRows(four, false).map((r) => r.kind)).toEqual(['step', 'step', 'step', 'step'])
    expect(crumbRows(four, true)).toEqual([
      { kind: 'step', step: step('a') },
      { kind: 'fold', steps: [step('b'), step('c')] },
      { kind: 'step', step: step('d') },
    ])
    expect(crumbRows([step('a'), step('b')], true).map((r) => r.kind)).toEqual(['step', 'step'])
  })
})

describe('overflows', () => {
  it('tells a row too wide for its room, or a step whose name is cut short', () => {
    const row = document.createElement('ol')
    Object.defineProperties(row, { scrollWidth: { value: 500 }, clientWidth: { value: 400 } })
    expect(overflows(row)).toBe(true)
    const fits = document.createElement('ol')
    const label = document.createElement('span')
    label.setAttribute('data-step-label', '')
    Object.defineProperties(label, { scrollWidth: { value: 120 }, clientWidth: { value: 80 } })
    fits.append(label)
    expect(overflows(fits)).toBe(true)
    label.remove()
    expect(overflows(fits)).toBe(false)
  })
})

describe('the floating breadcrumb', () => {
  const model = buildModel(FIXTURE_GRAPH)
  const clusters = buildClusters(model)
  const tree = buildHierarchy(model, clusters)

  /** A map state whose selection the breadcrumb's picks change, as the page's does. */
  function Harness({ start }: { start: number }) {
    const [selected, setSelected] = React.useState(start)
    const [picked, setPicked] = React.useState<string | null>(null)
    const m = {
      model,
      clusters,
      tree,
      selected,
      picked,
      open: new Set<string>(),
      select: (p: number) => setSelected(p),
      setPicked,
      setDetailsOpen: vi.fn(),
      view: { current: null },
    } as unknown as MapState
    return <Breadcrumb m={m} placement="floating" />
  }

  /** Every row is too wide while `tight` holds (the steps' names are cut short in it). */
  let tooWide = true
  beforeEach(() => {
    tooWide = true
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.tagName === 'OL' && tooWide ? 900 : 0
    })
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400)
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  const nav = () => screen.getByRole('navigation', { name: 'Where you are on the map' })
  const decision = () => indexIn(model, 'decision:0001')

  it('shows every step of a trail that fits its room', () => {
    tooWide = false
    render(<Harness start={decision()} />)
    expect(
      within(nav())
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Sprecher East', 'Governance', 'Decision records', 'First decision'])
  })

  it('folds the middle of a trail too wide for its room behind a "…" button, keeping the first and the current step', async () => {
    const { container } = render(<Harness start={decision()} />)
    expect(within(nav()).getByRole('button', { name: 'Sprecher East' })).toBeTruthy()
    expect(within(nav()).getByRole('button', { name: 'First decision' })).toBeTruthy()
    expect(within(nav()).queryByRole('button', { name: 'Governance' })).toBeNull()
    const more = within(nav()).getByRole('button', {
      name: 'Show 2 more steps: Governance, Decision records',
    })
    const user = userEvent.setup()
    await user.click(more)
    const list = screen.getByRole('dialog', { name: 'More steps' })
    expect(
      within(list)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Governance', 'Decision records'])
    await expectAccessible(container)
  })

  it('puts the focus on the step picked from the list once it is drawn, never on the page', async () => {
    tooWide = true
    render(<Harness start={decision()} />)
    const user = userEvent.setup()
    await user.click(within(nav()).getByRole('button', { name: /Show 2 more steps/ }))
    await user.click(screen.getByRole('button', { name: 'Governance' }))
    expect(screen.queryByRole('dialog', { name: 'More steps' })).toBeNull()
    expect(document.activeElement?.textContent).toBe('Governance')
    expect(nav().contains(document.activeElement)).toBe(true)
  })

  it('keeps the focus on a shown step that is picked, as the trail changes around it', async () => {
    tooWide = false
    render(<Harness start={decision()} />)
    const user = userEvent.setup()
    const root = within(nav()).getByRole('button', { name: 'Sprecher East' })
    await user.click(root)
    expect(document.activeElement).toBe(root)
    expect(
      within(nav())
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Sprecher East'])
  })

  it('opens the list from the keyboard and closes it on Escape, focus back on the "…" button', async () => {
    render(<Harness start={decision()} />)
    const user = userEvent.setup()
    const more = within(nav()).getByRole('button', { name: /Show 2 more steps/ })
    more.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('dialog', { name: 'More steps' })).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'More steps' })).toBeNull()
    expect(document.activeElement).toBe(more)
  })
})

describe('the breadcrumb on a phone', () => {
  afterEach(cleanup)

  it('shows every step, inline, where the steps wrap', () => {
    const model = buildModel(FIXTURE_GRAPH)
    const clusters = buildClusters(model)
    const m = {
      model,
      clusters,
      tree: buildHierarchy(model, clusters),
      selected: indexIn(model, 'decision:0001'),
      picked: null,
      open: new Set<string>(),
    } as unknown as MapState
    render(<Breadcrumb m={m} placement="inline" />)
    expect(screen.getByRole('button', { name: 'Governance' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /more steps/ })).toBeNull()
  })
})
