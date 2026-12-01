// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH } from './fixture'
import type { Vocabulary } from './focus'
import { Legends } from './Legends.client'
import { buildModel } from './model'
import { buildStyles } from './style'

afterEach(cleanup)

const model = buildModel(FIXTURE_GRAPH)
const styles = buildStyles(model.graph.layers.map((l) => l.key))
const vocabulary = (kinds: string[]): Vocabulary => ({
  kinds: new Map(kinds.map((k) => [k, 3])),
  layers: new Map(model.graph.layers.map((l) => [l.key, 2])),
  scope: 'focus',
})

describe('the compact legend', () => {
  const compact = (kinds: string[]) => {
    render(
      <Legends model={model} styles={styles} vocabulary={vocabulary(kinds)} layout="compact" />,
    )
    return screen.getByRole('list')
  }

  it('wraps onto a second line instead of hiding items behind a sideways scroll', () => {
    // a scrolling list a keyboard cannot reach fails axe in a real browser (scrollable-region-focusable)
    const list = compact(['ui', 'data', 'api', 'rule', 'doc'])
    expect(list.className).toMatch(/\bflex-wrap\b/)
    expect(list.className).not.toMatch(/overflow-x|flex-nowrap|mask-image|truncate/)
    for (const item of within(list).getAllByRole('listitem'))
      expect(item.innerHTML).not.toMatch(/truncate/)
  })

  it('explains the marks a node carries, in a few words each', () => {
    const list = compact([])
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent?.replace('→', '')),
    ).toEqual(['Area', 'Part', 'More inside', 'Has watch-outs', 'Uses'])
  })

  it('names only the kinds drawn in a colour of their own, tables and endpoints, when they are in scope', () => {
    // every other part takes its domain's colour on the map, so a colour per kind would not match the dots
    const list = compact(['ui', 'data', 'api', 'rule'])
    expect(within(list).getByText('Tables and blocks')).toBeTruthy()
    expect(within(list).getByText('Endpoints and jobs')).toBeTruthy()
    expect(within(list).queryByText('Screens and components')).toBeNull()
    expect(within(list).queryByText('Rules and checks')).toBeNull()
    cleanup()
    expect(within(compact(['ui'])).queryByText('Tables and blocks')).toBeNull()
  })
})
