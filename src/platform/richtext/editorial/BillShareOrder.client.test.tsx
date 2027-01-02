// @vitest-environment jsdom
import { createRequire } from 'node:module'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { BILL_GAP, BILL_PAIR, BillShare } from './BillShare.client'
import { BREAKDOWN, city, estimate, PROPS, RATES_PANEL } from './billShareFixtures'

afterEach(cleanup)

describe('BillShare, the order of the tab and its three rows (#1111, #1121)', () => {
  it('shows the estimate’s notes only in the row on why the bill may differ, closed until opened (#1111)', () => {
    render(<BillShare {...PROPS}>x</BillShare>)
    const row = screen
      .getByText('Why your bill may differ')
      .closest('details') as HTMLDetailsElement
    expect(row.open).toBe(false)
    expect(row.textContent).toMatch(/a rough estimate/i)
    expect(row.textContent).toContain('Uses 2027 rates.')
    expect(screen.getAllByText(/a rough estimate/i)).toHaveLength(1)
  })

  it('shows the breakdown’s date and source in the sources row, not under its bars (#1180)', () => {
    const dated = {
      ...BREAKDOWN,
      asOf: 'Mayor’s proposal, October 2026',
      sources: [{ label: '2027 Executive Operating Budget', href: 'https://example.org/budget' }],
    }
    render(
      <BillShare {...PROPS} {...city} cityBreakdown={dated}>
        x
      </BillShare>,
    )
    const where = screen.getByText('Your City tax breakdown').closest('details') as HTMLElement
    expect(within(where).queryByText('Mayor’s proposal, October 2026')).toBeNull()
    expect(within(where).queryByRole('link', { name: /Executive Operating Budget/ })).toBeNull()
    const sources = screen.getByText('Sources').closest('details') as HTMLElement
    expect(within(sources).getByText('Mayor’s proposal, October 2026')).toBeTruthy()
    expect(
      within(sources).getAllByRole('link', { name: /Executive Operating Budget/ }),
    ).toHaveLength(1)
  })

  it('lists the shown year’s further sources in the sources row, each address once (#2285)', () => {
    const link = (label: string, href: string) => ({
      label,
      href,
      external: true,
      appearance: 'default' as const,
    })
    const county = link('County budget', 'https://example.org/county')
    const years = PROPS.years.map((year) =>
      year.year === 2027
        ? { ...year, source: county, sources: [county, link('College', 'https://example.org/c')] }
        : year,
    )
    render(
      <BillShare {...PROPS} years={years}>
        x
      </BillShare>,
    )
    const sources = screen.getByText('Sources').closest('details') as HTMLElement
    const shown = within(sources)
      .getAllByRole('link')
      .map((element) => element.getAttribute('href'))
    expect(shown).toEqual(['https://example.org/county', 'https://example.org/c'])
  })

  it('names what can make a real bill differ, and where to tell us when it does', () => {
    render(<BillShare {...PROPS}>x</BillShare>)
    const row = screen
      .getByText('Why your bill may differ')
      .closest('details') as HTMLDetailsElement
    expect(row.textContent).toMatch(/isn’t official or tax advice/)
    expect(row.textContent).toMatch(/assessed value of your home may differ/)
    expect(row.textContent).toMatch(
      /Credits, exemptions, who owns the home and the type of property/,
    )
    const tellUs = within(row).getByRole('link', { name: 'send us a note' })
    expect(tellUs.getAttribute('href')).toBe('/contact')
  })

  it('draws the row’s title and notes from the block, so an editor can change them (#1158)', () => {
    render(
      <BillShare
        {...PROPS}
        rows={{ ...PROPS.rows, differ: 'Read this first' }}
        notes={[{ when: 'always', text: 'Custom note for {year}.', link: null }]}
      >
        x
      </BillShare>,
    )
    const row = screen.getByText('Read this first').closest('details') as HTMLDetailsElement
    expect(row.textContent).toContain('Custom note for 2027.')
    expect(row.textContent).not.toMatch(/rough estimate/i)
    expect(screen.queryByText('Why your bill may differ')).toBeNull()
  })

  it('puts the same space above the estimator as below it, from one shared value (#1142)', () => {
    render(<BillShare {...PROPS} {...city} source={PROPS.years[0]?.source} />)
    const estimator = screen.getByRole('region', { name: 'Rough Estimator' })
    const stack = estimator.parentElement as HTMLElement
    // The intro, the estimator and the answer card are siblings in one stack, with no margin of their own
    expect(stack.className).toContain(BILL_GAP)
    expect(stack.contains(screen.getByText(PROPS.intro))).toBe(true)
    // The answer card sits in a pair with the rates panel, which is the stack's child (#1351)
    const pair = screen.getByRole('region', { name: 'Your City tax' }).parentElement as HTMLElement
    expect(pair.parentElement).toBe(stack)
    expect(pair.className).toBe(BILL_PAIR)
    expect(BILL_PAIR).toContain(`gap-${BILL_GAP.replace('space-y-', '')}`)
    for (const node of [
      estimator.previousElementSibling,
      estimator,
      estimator.nextElementSibling,
      pair,
    ]) {
      expect(node?.className).not.toMatch(/(^|\s)-?m[tby]-/)
    }
  })

  it("makes that space the rich text paragraph spacing, from the typography plugin's own value (#1142)", () => {
    const styles = createRequire(import.meta.url)('@tailwindcss/typography/src/styles.js') as {
      DEFAULT: { css: { p?: { marginTop?: string } }[] }
    }
    const paragraph = styles.DEFAULT.css.find((rule) => rule.p?.marginTop)?.p?.marginTop
    // 1.25em of the 1rem prose text is 1.25rem, which is Tailwind's spacing step 5
    expect(paragraph).toBe('1.25em')
    expect(BILL_GAP).toBe('space-y-5')
  })

  it('draws the tab in one order: intro, the estimator, the answer, the whole bill with the breakdown under the City, the two rows, the rest (#1111, #1163)', () => {
    render(
      <BillShare {...PROPS} {...city} source={PROPS.years[0]?.source}>
        <p>The rest</p>
      </BillShare>,
    )
    const bill = screen.getByRole('region', { name: 'Your whole property tax bill' })
    const breakdown = screen.getByText('Your City tax breakdown')
    const order = [
      screen.getByText(PROPS.intro),
      screen.getByRole('region', { name: 'Rough Estimator' }),
      screen.getByRole('region', { name: 'Your City tax' }),
      screen.getByRole('region', { name: RATES_PANEL }),
      within(bill).getByText('Metropolitan Schools'),
      within(bill).getByText('City of Madison'),
      breakdown,
      screen.getByText('Why your bill may differ'),
      screen.getByText('Sources'),
      screen.getByText('The rest'),
    ]
    order.slice(1).forEach((node, i) => {
      const before = order[i] as Node
      expect(before.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
    // The breakdown is a row of the whole bill itself, directly under the City's row
    expect(bill.contains(breakdown)).toBe(true)
    const cityRow = within(bill).getByText('City of Madison').closest('li') as HTMLElement
    expect(cityRow.nextElementSibling?.contains(breakdown)).toBe(true)
  })

  it('shows the intro once, with the estimator drawing none of its own', () => {
    render(<BillShare {...PROPS}>x</BillShare>)
    expect(screen.getAllByText(PROPS.intro)).toHaveLength(1)
  })

  it('starts with every row closed, the breakdown too, and each source appears once (#1111, #1163)', () => {
    const { container } = render(
      <BillShare {...PROPS} {...city} source={PROPS.years[0]?.source}>
        x
      </BillShare>,
    )
    const rows = Array.from(container.querySelectorAll('details'))
    expect(rows).toHaveLength(3)
    expect(rows.map((row) => row.open)).toEqual([false, false, false])
    // The tab's source and the year's source are the same link: listed once
    fireEvent.click(screen.getByRole('button', { name: '2026' }))
    expect(screen.getAllByRole('link', { name: /City tax detail/ })).toHaveLength(1)
  })

  it('answers with the City’s tax, its increase and how sure we are, once', () => {
    render(
      <BillShare {...PROPS} {...city}>
        x
      </BillShare>,
    )
    const answer = screen.getByRole('region', { name: 'Your City tax' })
    expect(answer.textContent).toContain('$3,467')
    expect(answer.textContent).toContain('Up $91 a year, about $7.58 a month')
    expect(answer.textContent).toContain(
      'Average home: $500,300. The City is 37% of the whole bill.',
    )
    // The 2027 switch has a stored note, so the Estimate tag shows, with the "not final" look: on the
    // answer card, the rates panel and the whole bill, which show the one tag alike (#1417)
    expect(screen.getAllByText('Estimate')).toHaveLength(3)
  })

  it('has the badge follow the year chosen, so it never disagrees with the year control (#1118)', () => {
    render(
      <BillShare {...PROPS} {...city}>
        x
      </BillShare>,
    )
    const answer = () => screen.getByRole('region', { name: 'Your City tax' })
    const rates = () => screen.getByRole('region', { name: /^\d{4} (city rate|rates)$/ })
    const bill = () => screen.getByRole('region', { name: 'Your whole property tax bill' })
    expect(rates().textContent).toContain('Estimate')
    fireEvent.click(screen.getByRole('button', { name: '2026' }))
    // 2026 has no note: its rates are the City's own, so the rates panel shows no tag, while the City tax
    // card and the whole bill keep theirs, since they only know the average home
    expect(rates().textContent).not.toContain('Estimate')
    expect(answer().textContent).toContain('Estimate')
    expect(bill().textContent).toContain('Estimate')
    fireEvent.click(screen.getByRole('button', { name: '2027' }))
    expect(rates().textContent).toContain('Estimate')
  })

  it('labels the answer for the average home, then for the reader’s own home after an estimate (#1118)', async () => {
    render(
      <BillShare {...PROPS} {...city}>
        x
      </BillShare>,
    )
    expect(screen.getByText('City tax on an average home')).toBeTruthy()
    await estimate('$1,000,600')
    expect(screen.getByText('City tax on your home')).toBeTruthy()
    expect(screen.queryByText('City tax on an average home')).toBeNull()
  })

  it('puts the whole bill in its own card, titled on top with no amount, the total as its last row (#1118)', () => {
    render(<BillShare {...PROPS}>x</BillShare>)
    const card = screen.getByRole('region', { name: 'Your whole property tax bill' })
    expect(card.className).toContain('border')
    const title = screen.getByText('Your whole bill')
    expect(title.textContent).toBe('Your whole bill')
    const total = screen.getByText('Total property tax').closest('p') as HTMLElement
    expect(total.textContent).toMatch(/^Total property tax\$\d/)
    expect(total.className).toContain('font-bold')
    // The last line of the card, in the receipt's grid after its rows (#1163)
    expect(card.querySelector('[data-share-bill] > :last-child > :last-child')).toBe(total)
  })

  it('has no accessibility violations with every row open', async () => {
    const { container } = render(
      <BillShare {...PROPS} {...city} source={PROPS.years[0]?.source}>
        x
      </BillShare>,
    )
    container.querySelectorAll('details').forEach((row) => row.setAttribute('open', ''))
    await expectAccessible(container)
  })
})
