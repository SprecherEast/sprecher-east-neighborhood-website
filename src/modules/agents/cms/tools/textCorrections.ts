import { z } from 'zod'

import { CHART_LIMITS } from '@/platform/lib/chart/spec'
import { isLinkAddress, LINK_ADDRESS_HINT } from '@/platform/lib/linkAddress'
import { LINK_LABEL_MAX } from '@/platform/richtext/editorial/editorialLimits'

import { SUGGESTION_CAPS as CAPS } from '../../domain/suggestion'
import { text } from './schemas'

/**
 * The two changes `draftRevision` makes to the current text without sending it again: its links
 * (#1943) and a few exact words (#2208). What each finds and refuses in the text is decided in
 * `domain/replaceLinks.ts` and `domain/replaceText.ts`.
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
    to: z
      .string()
      .max(LINK_TO_MAX)
      .refine((address) => address === address.trim() && isLinkAddress(address), LINK_ADDRESS_HINT)
      .describe('The address it gets: a full http(s) address or a site path.'),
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
