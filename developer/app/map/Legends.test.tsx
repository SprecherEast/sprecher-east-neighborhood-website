// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH } from './fixture'
import type { Vocabulary } from './focus'
import { Legends } from './Legends.client'
import { THICKNESS_SAMPLES } from './lineSpec'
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

  it('has the five marks of the agreed spec, then the line that says a thicker line is more links', () => {
    const list = compact(['ui', 'data', 'api'])
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent?.replace('→', '')),
    ).toEqual([
      'Group or area',
      'Screen',
      'Collapsed',
      'Has watch-outs',
      'Opens',
      'Thicker line: more links',
    ])
  })

  it('adds the marks of the To remove and To build layers only while each is on', () => {
    render(
      <Legends
        model={model}
        styles={styles}
        vocabulary={vocabulary([])}
        layersOn={new Set(['to-remove'])}
        layout="compact"
      />,
    )
    const items = within(screen.getByRole('list'))
      .getAllByRole('listitem')
      .map((li) => li.textContent)
    expect(items).toEqual(expect.arrayContaining(['Line to remove', 'Violations to remove']))
    expect(items).not.toContain('Planned use')
  })

  it('shows a thin and a thick sample of the line beside that note, the widths the line spec gives', () => {
    const list = compact([])
    const item = within(list).getByText('Thicker line: more links').closest('li') as HTMLElement
    const bars = [...item.querySelectorAll('span[data-thickness]')] as HTMLElement[]
    expect(bars.map((b) => b.style.height)).toEqual([
      `${THICKNESS_SAMPLES.thin}px`,
      `${THICKNESS_SAMPLES.thick}px`,
    ])
  })
})
