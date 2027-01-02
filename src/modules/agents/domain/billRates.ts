/**
 * Setting the rates of one year of the tax bill in a live post's text without rewriting it (#2285,
 * decision 0027): a pure walk over the stored rich text that changes only that year's row of the one
 * bill, and there only the rates, sources and note named, and returns every other node as the same object,
 * so a save writes it back as it was. A text with no bill or several, or a year the bill doesn't
 * have once, is refused, so a call never changes a figure nobody meant.
 */

import { BILL_BODIES, type MillRates } from '@/platform/lib/billShare'

import { isNode } from './pictures'
import { type Node, rewriteNodes } from './richTextWalk'

/** Where a rate is from: the words a reader sees and the address they open. */
export type BillSource = { label: string; url: string }

/**
 * The rates to set for one budget year, in dollars per $1,000 of assessed value, and where they are
 * from: a rate left out stays as it is, and so do the sources, which are otherwise replaced whole. A
 * null note takes off the word that marks the year's rates as not final.
 */
export type BillRatesChange = MillRates & {
  year: number
  sources?: readonly BillSource[]
  note?: null
}

const isBill = (node: Node): boolean => node.blockType === 'billShare'
const rowsOf = (value: unknown): Node[] => (Array.isArray(value) ? value.filter(isNode) : [])

const refused = (reason: string) => ({ problem: `Nothing was changed: ${reason}` })

/** Every tax bill in the text, wherever it sits (a tab's panel, for one). */
function billsIn(content: unknown): Node[] {
  const bills: Node[] = []
  rewriteNodes(content, (node) => {
    if (isBill(node)) bills.push(node)
    return node
  })
  return bills
}

/** Whether a row already lists exactly these sources, in this order. */
function hasSources(row: Node, sources: readonly BillSource[]): boolean {
  const stored = rowsOf(row.sources)
  return (
    stored.length === sources.length &&
    sources.every(
      ({ label, url }, i) => stored[i]?.linkLabel === label && stored[i]?.linkUrl === url,
    )
  )
}

/** The text with that year's rates and sources set, or why nothing is. */
export function setBillRatesIn(
  content: unknown,
  { year, sources, note, ...rates }: BillRatesChange,
  newId: () => string,
): { content: unknown } | { problem: string } {
  const [bill, another] = billsIn(content)
  if (!bill) return refused('the current text has no tax bill for billRates to change.')
  if (another) return refused('the current text has more than one tax bill. Ask staff in Admin.')
  const [row, twin] = rowsOf(bill.years).filter((stored) => stored.year === year)
  if (!row) return refused(`the tax bill has no row for ${year}. Staff add a year in Admin.`)
  if (twin) return refused(`the tax bill has more than one row for ${year}. Ask staff in Admin.`)

  const set = BILL_BODIES.filter((body) => rates[body] !== undefined && rates[body] !== row[body])
  const newSources = sources !== undefined && !hasSources(row, sources) ? sources : undefined
  const clearsNote = note === null && Boolean(row.note)
  if (set.length === 0 && !newSources && !clearsNote) {
    return refused(`the tax bill already has these rates and sources for ${year}.`)
  }
  const changed: Node = {
    ...row,
    ...Object.fromEntries(set.map((body) => [body, rates[body]])),
    ...(clearsNote ? { note: null } : {}),
    ...(newSources
      ? {
          sources: newSources.map(({ label, url }) => ({
            id: newId(),
            linkLabel: label,
            linkUrl: url,
          })),
        }
      : {}),
  }
  return { content: rewriteNodes(content, (node) => (node === row ? changed : node)) }
}
