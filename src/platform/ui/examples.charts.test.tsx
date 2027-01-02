// @vitest-environment jsdom
/**
 * The chart and share examples, held to their words (#1538): the sweep in `examples.test.tsx`
 * draws each one and runs axe, but not whether a hand-written drawing part agrees with the numbers
 * the site would work out, whether parts add up, or what a press does.
 */
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { toBreakdown } from '@/platform/lib/chart/breakdown'

import { BarChartSvg } from './chart/adapters/visx/BarChartSvg'
import { toBarModel } from './chart/adapters/visx/barModel'
import { BreakdownChart } from './chart/adapters/breakdown/BreakdownChart'
import * as breakdown from './chart/adapters/breakdown/BreakdownChart.examples'
import * as barChart from './chart/adapters/visx/BarChartSvg.examples'
import * as chart from './chart/Chart.examples'
import * as dataTable from './chart/ChartDataTable.examples'
import { CHART_PALETTE } from './chart/chartPalette'
import * as zoom from './chart/ChartZoom.examples'
import * as scaled from './chart/ScaledBreakdown.examples.client'
import { defaultSettings, type Example } from './example'
import * as bill from './ShareBill.examples'
import * as pressedBill from './ShareBill.examples.client'
import * as strip from './ShareStrip.examples'

vi.mock('next/link', async () => (await import('./testing/nextLinkDouble')).nextLinkDouble)

afterEach(cleanup)

const draw = (example: unknown, values: Record<string, unknown> = {}) => {
  const { render: of, settings } = example as Example
  return render(<>{of({ ...defaultSettings(settings), ...values } as never)}</>)
}

/** The one element a selector names; an example without it fails here */
const find = (container: Element, selector: string) => {
  const found = container.querySelector(selector)
  if (!found) throw new Error(`no ${selector}`)
  return found
}

/** Every table of a drawing, row by row, as text */
const rowsOf = (container: Element) =>
  [...container.querySelectorAll('tr')].map((row) =>
    [...row.children].map((cell) => cell.textContent),
  )

const dollars = (text: string) => Number(text.replace(/[$,]/g, ''))

const BUDGET = {
  kind: 'breakdown',
  title: 'Sample: a club budget',
  summary: 'Made-up figures.',
  unit: 'usd',
  squareValue: 100,
  areas: [
    {
      key: 'events',
      label: 'Events',
      value: 5000,
      pieces: [
        { key: 'picnic', label: 'Picnic', value: 3000, shown: true },
        { key: 'movie', label: 'Movie night', value: 2000 },
      ],
    },
    { key: 'garden', label: 'Garden', value: 3000 },
    { key: 'supplies', label: 'Supplies', value: 2000 },
  ],
} as const

const HOURS = {
  kind: 'stacked',
  orientation: 'horizontal',
  title: 'Sample: garden hours',
  summary: 'Made-up figures.',
  unit: 'count',
  x: ['April', 'May'],
  series: [
    { key: 'done', label: 'Done', values: [12, 6] },
    { key: 'planned', label: 'Planned', values: [8, 10], pattern: 'hatch' },
  ],
} as const

describe('chart examples (#1538)', () => {
  it.each([
    ['Default', chart.Default],
    ['Stacked', chart.Stacked],
  ] as const)("the data table example holds Chart's own numbers: %s", (name, source) => {
    const own = rowsOf(draw(source).container)
    cleanup()

    expect(rowsOf(draw(dataTable[name]).container)).toEqual(own)
  })

  it('draws the hand-written breakdown as the site would work it out', () => {
    const own = find(draw(breakdown.WithSquares).container, '.space-y-5').innerHTML
    cleanup()
    const worked = find(
      render(
        <BreakdownChart
          model={toBreakdown(BUDGET as never)}
          squareValue={100}
          titleId="breakdown-squares-title"
          descId="breakdown-squares-note"
        />,
      ).container,
      '.space-y-5',
    ).innerHTML

    expect(own).toBe(worked)
  })

  it('draws the hand-written bar rows as the site would work them out', () => {
    const own = find(draw(barChart.Stacked).container, 'svg').innerHTML
    cleanup()
    const worked = find(
      render(
        <BarChartSvg
          model={toBarModel(HOURS as never)}
          titleId="bars-stacked-title"
          descId="bars-stacked-note"
          palette={CHART_PALETTE}
        />,
      ).container,
      'svg',
    ).innerHTML

    expect(own).toBe(worked)
  })

  it('Enlarge draws the same chart bigger, in a dialog', async () => {
    draw(zoom.Default)
    expect(screen.queryByRole('dialog')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: /^Enlarge chart/ }))

    const dialog = screen.getByRole('dialog')
    expect(dialog.querySelector('[data-chart-drawing]')).not.toBeNull()
    expect(dialog.innerHTML).toContain('max-w-[var(--chart-large-width)]')
  })

  it('a press fills the bars again', async () => {
    // jsdom has no animations: stand in for the ones a browser gives each bar
    const play = vi.fn()
    Element.prototype.getAnimations = () => [{ cancel: vi.fn(), play } as unknown as Animation]
    draw(scaled.FillsAgain)

    await userEvent.click(screen.getByRole('button', { name: 'Fill the bars again' }))

    expect(play).toHaveBeenCalled()
    Reflect.deleteProperty(Element.prototype, 'getAnimations')
  })

  it('a doubled breakdown doubles its amounts', () => {
    const amounts = (factor: string) => {
      const { container } = draw(scaled.Default, { factor })
      const found = [...container.querySelectorAll('[data-amount]')].map((a) =>
        dollars(a.textContent ?? ''),
      )
      cleanup()
      return found
    }

    expect(amounts('2')).toEqual(amounts('1').map((value) => value * 2))
  })
})

/** The amounts and percents of a bill's rows, and its total */
const billOf = (container: Element) => ({
  percents: [...container.querySelectorAll('[data-share-row]')].map((row) =>
    Number((row.children[1]?.textContent ?? '').replace('%', '')),
  ),
  amounts: [...container.querySelectorAll('[data-share-row]')].map((row) =>
    dollars(row.children[2]?.textContent ?? ''),
  ),
  total: dollars(
    find(container, '[data-share-bill] > div:last-child > p').lastChild?.textContent ?? '',
  ),
})

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

describe('share examples (#1538)', () => {
  it.each([
    ['Default', bill.Default],
    ['Nested', bill.WithARowUnderASlice],
    ['Tones', bill.EveryTone],
    ['Pressed', pressedBill.ChangingTotal],
  ] as const)('the parts of the %s bill add up', (_name, example) => {
    const { percents, amounts, total } = billOf(draw(example).container)

    expect(sum(percents)).toBe(100)
    expect(sum(amounts)).toBe(total)
  })

  it('a press changes the amounts and the total together', async () => {
    const { container } = draw(pressedBill.ChangingTotal)
    const before = billOf(container).total

    await userEvent.click(screen.getByRole('button', { name: 'Double the sample fund' }))

    const after = billOf(container)
    expect(after.total).toBe(before * 2)
    expect(sum(after.amounts)).toBe(after.total)
  })

  it.each([strip.Default, strip.EveryTone])(
    'a strip writes beside itself what its colors stand for',
    (example) => {
      const { container } = draw(example)
      const spoken = find(container, 'svg').getAttribute('aria-label') ?? ''
      const parts = spoken.slice(spoken.indexOf(': ') + 2).split(', ')

      for (const part of parts) expect(container.textContent).toContain(part)
    },
  )
})
