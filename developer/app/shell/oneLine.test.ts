import { describe, expect, it } from 'vitest'

import { oneLine } from './oneLine'

describe('oneLine, a component described in one line', () => {
  it.each([
    [
      'its first sentence, without the asides',
      "An event's day as a calendar tile, the month over the day (#1829). It is decoration.",
      "An event's day as a calendar tile, the month over the day.",
    ],
    [
      'the words and not the code marks around them',
      'A resolved CMS link as a `Button` in the look the editor chose.',
      'A resolved CMS link as a Button in the look the editor chose.',
    ],
    [
      'what it is, not the details after a colon or a semicolon',
      'One whole as a bill (#1111, #1118), laid out like a receipt: its title on top, then a row.',
      'One whole as a bill, laid out like a receipt.',
    ],
    [
      'the whole sentence when a colon comes after only a few words',
      'A form: react-hook-form with a Zod schema. It shows a message.',
      'A form: react-hook-form with a Zod schema.',
    ],
    [
      'an aside inside an aside, and one before a comma',
      'One tile for each part (three (or six) across), with its name under it',
      'One tile for each part, with its name under it.',
    ],
    [
      'a question or an example with a period inside a word',
      'A next.config value. More.',
      'A next.config value.',
    ],
    [
      'one sentence when the next starts with a code mark or a quote',
      'Badges in a row that wraps. `plated` lays each on a plate. "Enlarge" opens it.',
      'Badges in a row that wraps.',
    ],
    ['nothing for a component that says nothing', '', ''],
  ])('keeps %s', (_what, description, expected) => {
    expect(oneLine(description)).toBe(expected)
  })
})
