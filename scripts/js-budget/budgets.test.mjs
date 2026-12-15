import { describe, expect, it } from 'vitest'

import {
  budgetsFrom,
  compareWithBudgets,
  reportLines,
  summaryTable,
  updatedBudgets,
  writeLines,
} from './budgets.mjs'

describe('budgetsFrom', () => {
  it('adds the margin and rounds up to a whole kB', () => {
    expect(budgetsFrom({ '/': 100_000, '/faq': 100_001 }, 2)).toEqual({ '/': 102, '/faq': 103 })
  })
})

describe('updatedBudgets', () => {
  const budget = { marginPercent: 2, routes: { '/': 102, '/faq': 300, '/old': 50 } }

  it('adds a page with no budget at its size plus the margin', () => {
    const { routes, changes } = updatedBudgets({ '/': 100_000, '/new': 10_000 }, budget)
    expect(routes['/new']).toBe(11)
    expect(changes.added).toEqual(['/new'])
  })

  it('lowers a budget the page has shrunk under', () => {
    const { routes, changes } = updatedBudgets({ '/faq': 200_000 }, budget)
    expect(routes['/faq']).toBe(204)
    expect(changes.lowered).toEqual(['/faq'])
  })

  it('never raises a budget, even for a page that grew within its margin', () => {
    const { routes, changes } = updatedBudgets({ '/': 101_900 }, budget)
    expect(routes['/']).toBe(102)
    expect(changes.kept).toEqual(['/'])
    expect(changes.lowered).toEqual([])
  })

  it('drops the budget of a page that is gone', () => {
    const { routes, changes } = updatedBudgets({ '/': 100_000 }, budget)
    expect(routes).toEqual({ '/': 102 })
    expect(changes.dropped).toEqual(['/faq', '/old'])
  })

  it('says what it did, and that raising stays a hand edit', () => {
    const text = writeLines(updatedBudgets({ '/': 100_000, '/new': 1000 }, budget)).join('\n')
    expect(text).toContain('Added 1: /new')
    expect(text).toContain('Dropped 2: /faq, /old')
    expect(text).toContain('Kept 1 (a budget is raised only by hand')
  })
})

describe('compareWithBudgets', () => {
  const budget = { marginPercent: 2, routes: { '/': 102, '/faq': 300, '/old': 50 } }

  it('finds the pages over budget, without a budget, gone, and well under', () => {
    const result = compareWithBudgets({ '/': 102_001, '/faq': 200_000, '/new': 10_000 }, budget)
    expect(result.over.map((row) => row.route)).toEqual(['/'])
    expect(result.unbudgeted).toEqual(['/new'])
    expect(result.gone).toEqual(['/old'])
    expect(result.canLower.map((row) => row.route)).toEqual(['/faq'])
    expect(result.passed).toBe(false)
  })

  it('passes when every page is within its budget', () => {
    const result = compareWithBudgets(
      { '/': 102_000, '/faq': 299_000 },
      { marginPercent: 2, routes: { '/': 102, '/faq': 300 } },
    )
    expect(result.passed).toBe(true)
    expect(result.canLower).toEqual([])
  })

  it('hints to lower a budget only past twice the margin', () => {
    const routes = { '/faq': 300 }
    // Twice 2 % of 300 kB is 12 kB of room: 11 kB is noise, 13 kB is a real shrink.
    expect(compareWithBudgets({ '/faq': 289_000 }, { marginPercent: 2, routes }).canLower).toEqual(
      [],
    )
    expect(
      compareWithBudgets({ '/faq': 287_000 }, { marginPercent: 2, routes }).canLower,
    ).toHaveLength(1)
  })

  it('fails when no page was measured', () => {
    const result = compareWithBudgets({}, { marginPercent: 2, routes: {} })
    expect(result.passed).toBe(false)
    expect(reportLines(result).at(-1)).toBe('JavaScript budget: failed, no page measured')
  })
})

describe('reportLines', () => {
  it('names the page, its size, its budget and how to fix it', () => {
    const result = compareWithBudgets(
      { '/posts/[slug]': 476_400 },
      { marginPercent: 2, routes: { '/posts/[slug]': 475 } },
    )
    const text = reportLines(result).join('\n')
    expect(text).toContain('/posts/[slug] loads 476.4 kB of JavaScript, over its budget of 475 kB')
    expect(text).toContain('next/dynamic')
    expect(text).toContain('#2035')
    expect(text).toContain('raise its budget in scripts/js-budget.json')
  })

  it('says how to add a new page and drop a removed one', () => {
    const result = compareWithBudgets({ '/new': 1000 }, { marginPercent: 2, routes: { '/old': 5 } })
    const text = reportLines(result).join('\n')
    expect(text).toContain('/new has no budget')
    expect(text).toContain('never raises a budget')
    expect(text).toContain('/old has a budget but no page')
  })

  it('ends with one summary line', () => {
    const result = compareWithBudgets({ '/': 1000 }, { marginPercent: 2, routes: { '/': 2 } })
    expect(reportLines(result).at(-1)).toBe('JavaScript budget: passed, 1 page within budget')
  })
})

describe('summaryTable', () => {
  it('lists every page with its size, budget and room left, biggest first', () => {
    const result = compareWithBudgets(
      { '/': 1000, '/faq': 1500 },
      { marginPercent: 2, routes: { '/': 2, '/faq': 2 } },
    )
    const table = summaryTable(result)
    expect(table).toContain('| `/faq` | 1.5 kB | 2 kB | 0.5 kB |')
    expect(table.indexOf('/faq')).toBeLessThan(table.indexOf('| `/` |'))
  })
})
