import { z } from 'zod'

import { CHART_LIMITS } from '@/platform/lib/chart/spec'
import { isLinkAddress, LINK_ADDRESS_HINT } from '@/platform/lib/linkAddress'
import { BILL_SHARE_LIMITS, LINK_LABEL_MAX } from '@/platform/richtext/editorial/editorialLimits'

import { SUGGESTION_CAPS as CAPS } from '../../domain/suggestion'
import { text } from './schemas'

/**
 * The changes `draftRevision` makes to the current text without sending it again: its links
 * (#1943), a few exact words (#2208) and the rates of its tax bill (#2285). What each finds and
 * refuses in the text is decided in `domain/replaceLinks.ts`, `domain/replaceText.ts` and
 * `domain/billRates.ts`.
 */

/** The most links one call may change: a link fix names a handful, never the whole text. */
const MAX_LINK_REPLACEMENTS = 20

/** The most pieces of text one call may change, and the longest one: a few words, not a rewrite. */
const MAX_TEXT_REPLACEMENTS = 10
const EXACT_WORDS_MAX = 200
/** The longest words a link may be named by; an editor's link has no limit of its own. */
const LINK_WORDS_MAX = 300

/** What is no part of a line of words: control characters, line breaks and half a character. */
const NOT_IN_A_LINE = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u

/** Words of a text exactly as they are: refused, never trimmed, when they don't fit one line. */
const exactWords = z
  .string()
  .min(1)
  .max(EXACT_WORDS_MAX)
  .refine(
    (words) => words === words.trim() && !NOT_IN_A_LINE.test(words),
    'Send words on one line, with no space at either end and no control character',
  )

const textReplacement = z
  .object({
    from: exactWords.describe('The words as the text has them now, exactly, quotes included.'),
    to: exactWords.describe('The words that take their place, as plain text, not Markdown.'),
  })
  .strict()
  .refine(({ from, to }) => from !== to, 'The new words are the same as the old ones')

/** The tightest limit a link address is stored under (a chart source's), so a draft never holds one a publish would refuse. */
const LINK_TO_MAX = CHART_LIMITS.sourceHref

/** An address a link of the site may open, refused when it isn't one. */
const linkAddress = z
  .string()
  .max(LINK_TO_MAX)
  .refine((address) => address === address.trim() && isLinkAddress(address), LINK_ADDRESS_HINT)

const linkReplacement = z
  .object({
    from: z.string().min(1).max(CAPS.sourceUrl).describe('The address the link has now, exactly.'),
    words: z
      .string()
      .min(1)
      .max(LINK_WORDS_MAX)
      .optional()
      .describe(
        'The words the link has now, exactly, to change only the one link with this address and ' +
          'these words. They say which link and are not changed.',
      ),
    to: linkAddress.describe('The address it gets: a full http(s) address or a site path.'),
    text: text(LINK_LABEL_MAX).optional().describe('New words for the link, if they change.'),
  })
  .strict()

export const replaceLinks = z
  .array(linkReplacement)
  .min(1)
  .max(MAX_LINK_REPLACEMENTS)
  .refine(
    (list) =>
      list.every((a, i) =>
        list.every(
          (b, j) =>
            i === j ||
            a.from !== b.from ||
            (a.words !== undefined && b.words !== undefined && a.words !== b.words),
        ),
      ),
    'Each link may be named once: an address in the list twice needs different words each time',
  )
  .optional()
  .describe(
    'Fix links in the current text without sending it again: each from-address is changed ' +
      'to its to-address (and its words, if text is given; an autolink shows its new address), wherever it sits, blocks ' +
      'included, and nothing else in the text changes. Every link with the address changes, ' +
      'unless words names one of them. An address that matches no link, or words that match ' +
      'several, refuse the call. Not with bodyMarkdown.',
  )

export const replaceText = z
  .array(textReplacement)
  .min(1)
  .max(MAX_TEXT_REPLACEMENTS)
  .optional()
  .describe(
    'Change a few exact words in the current text, such as a price, without sending it again: ' +
      'blocks included; formatting, links and pictures stay. Words the text doesn’t have ' +
      'exactly once, or that run across formatting or sit in a link, refuse the call. Not ' +
      'with bodyMarkdown. The title and card text have fields of their own.',
  )

/** A rate in dollars per $1,000 of assessed value, within what the block's own fields take. */
const rate = z.number().positive().max(BILL_SHARE_LIMITS.rate).optional()

const billSource = z
  .object({
    label: text(LINK_LABEL_MAX).describe('The words of the link.'),
    url: linkAddress.describe('The page or document that shows the rate.'),
  })
  .strict()

export const billRates = z
  .object({
    year: z
      .number()
      .int()
      .min(BILL_SHARE_LIMITS.earliestYear)
      .max(BILL_SHARE_LIMITS.latestYear)
      .describe('The budget year of the row: 2027.'),
    schools: rate,
    city: rate,
    county: rate,
    matc: rate,
    sources: z
      .array(billSource)
      .min(1)
      .max(BILL_SHARE_LIMITS.sources)
      .optional()
      .describe(
        'Where the rates are from; the list replaces the one the year has. An address the ' +
          'Sources row already shows is not shown twice.',
      ),
    note: z
      .null()
      .optional()
      .describe(
        'null takes off the word that marks the year’s rates as not final, such as "proposed", ' +
          'once they all are.',
      ),
  })
  .strict()
  .refine(
    ({ year: _year, ...set }) => Object.keys(set).length > 0,
    'Name a rate, the sources or the note',
  )
  .optional()
  .describe(
    'Posts: set the rates of one year of the tax bill in the current text, each the net rate in ' +
      'dollars per $1,000 of assessed value, and the sources listed for that year. A rate left ' +
      'out stays as it is, and so does everything else in the text. A text without exactly one ' +
      'bill, or a year it doesn’t have, refuses the call. Not with bodyMarkdown.',
  )
