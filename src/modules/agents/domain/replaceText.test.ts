import { describe, expect, it } from 'vitest'

import {
  block,
  boldText,
  heading,
  linkNode,
  paragraph,
  root,
  text,
  type LexicalNode,
} from '@/platform/lib/lexicalNodes'

import { PICTURE_LINE, replaceTextIn } from './replaceText'

const doc = (...children: LexicalNode[]) => root(children)
const change = (content: unknown, ...pairs: [string, string][]) =>
  replaceTextIn(
    content,
    pairs.map(([from, to]) => ({ from, to })),
  )
const problemOf = (content: unknown, ...pairs: [string, string][]) => {
  const answer = change(content, ...pairs)
  return 'problem' in answer ? answer.problem : null
}
const steps = (body: string, extra: Record<string, unknown> = {}) =>
  block('b1', { blockType: 'steps', steps: [{ id: 's1', heading: 'Rent', body, ...extra }] })

describe('replaceTextIn', () => {
  it('changes only the words named, and returns every other node as the same object', () => {
    const before = [heading('h2', 'Prices'), steps('Bring a coat.')]
    const content = doc(...before, paragraph(text('Rental is $5 a day.')))
    const answer = change(content, ['$5', '$6']) as { content: typeof content }
    const [title, kept, changed] = answer.content.root.children
    expect(title).toBe(before[0])
    expect(kept).toBe(before[1])
    expect(changed).toEqual(paragraph(text('Rental is $6 a day.')))
    // The input is never changed
    expect(content.root.children[2]).toEqual(paragraph(text('Rental is $5 a day.')))
  })

  it('keeps the formatting of the words it changes', () => {
    const content = doc(paragraph(text('Rental is '), boldText('$5'), text(' a day.')))
    expect(change(content, ['$5', '$6'])).toEqual({
      content: doc(paragraph(text('Rental is '), boldText('$6'), text(' a day.'))),
    })
  })

  it('refuses words that run across formatting, or from plain words into a link', () => {
    const split = doc(paragraph(text('Rental is '), boldText('$5'), text(' a day.')))
    expect(problemOf(split, ['is $5 a', 'is $6 a'])).toContain('across formatting')
    const linked = doc(paragraph(text('See the '), linkNode('map', '/map')))
    expect(problemOf(linked, ['the map', 'a map'])).toContain('edge of a link')
  })

  it('counts words split by formatting too, so it never changes one of two', () => {
    const content = doc(
      paragraph(text('It costs $5 now.')),
      paragraph(text('Last year it '), boldText('costs'), text(' $5.')),
    )
    expect(problemOf(content, ['costs $5', 'costs $6'])).toContain('2 times')
  })

  it.each([
    ['in two paragraphs', doc(paragraph(text('$5 now')), paragraph(text('$5 then')))],
    ['in the text and a block', doc(paragraph(text('$5 now')), steps('Pay $5.'))],
    ['twice in one block', doc(steps('Pay $5.', { heading: 'The $5 ticket' }))],
    ['in plain words and a link’s', doc(paragraph(text('$5 or '), linkNode('$5 pass', '/pass')))],
    ['in two places that overlap', doc(paragraph(text('$5$5$5')))],
  ])('refuses words found several times: %s', (name, content) => {
    const words = name.includes('overlap') ? '$5$5' : '$5'
    expect(problemOf(content, [words, '$6'])).toMatch(/#1 is in the current text 2 times/)
  })

  it.each([
    ['$5', 'Rental is $50.'],
    ['$5', 'Rental is $5.50.'],
    ['5 PM', 'Doors open at 6:15 PM.'],
    ['rent', 'Skates are for rental.'],
    ['ice', 'A new price.'],
    ['can', 'You can’t skate.'],
    ['won', "It won't open."],
    ['t', 'You can’t go.'],
    ['’t', 'You can’t skate.'],
    ['can’', 'You can’t skate.'],
    ['neighbor', 'A neighbor’s skates.'],
    ['$5.', 'Rental is $5.50.'],
    ['cafe', 'At the cafe\u0301.'],
    ['\ud83d', 'Fun 😀 day'],
    ['\ude00', 'Fun 😀 day'],
    ['👨', 'For 👨‍👩‍👧 today'],
    ['👧', 'For 👨‍👩‍👧 today'],
    ['👍', 'Good 👍🏽 ice'],
    ['🇺', 'Flag 🇺🇸 day'],
  ])('refuses %s in “%s”, where it is only part of a word or number', (words, line) => {
    expect(problemOf(doc(paragraph(text(line))), [words, 'x'])).toContain('part of a longer')
  })

  it.each([
    ['word', "The 'word' here."],
    ['word', 'The ‘word’ here.'],
    ['word', 'The “word” here.'],
    ['can’t', 'You can’t skate.'],
    ['neighbors', 'The neighbors’ skates.'],
    ['90s', 'The ’90s night.'],
    ['cafe\u0301', 'At the cafe\u0301.'],
    ['👨‍👩‍👧', 'For 👨‍👩‍👧 today'],
    ['$5', 'It is $5, or $4.'],
    ['ten', 'Open ten-ish.'],
  ])('changes %s in “%s”, where it is a whole word', (words, line) => {
    expect(change(doc(paragraph(text(line))), [words, 'x'])).toEqual({
      content: doc(paragraph(text(line.replace(words, 'x')))),
    })
  })

  it('takes quotes and spaces exactly: straight ones don’t match curly ones', () => {
    const content = doc(paragraph(text('It’s the “early” price.')))
    expect(problemOf(content, ["It's", 'It was'])).toContain('exactly so, quotes and spaces')
    expect(problemOf(content, ['"early"', 'late'])).toContain('replaceText #1')
    expect(change(content, ['“early”', '“late”'])).toEqual({
      content: doc(paragraph(text('It’s the “late” price.'))),
    })
  })

  it('changes words in a block’s fields and in the rich text a block holds', () => {
    const tabs = block('t1', {
      blockType: 'sectionTabs',
      tabs: [{ id: 'a', label: 'Cost', panel: doc(paragraph(text('Skates: $5.'))) }],
    })
    expect(change(doc(steps('Pay $7 at the hut.'), tabs), ['$5', '$6'], ['$7', '$8'])).toEqual({
      content: doc(
        steps('Pay $8 at the hut.'),
        block('t1', {
          blockType: 'sectionTabs',
          tabs: [{ id: 'a', label: 'Cost', panel: doc(paragraph(text('Skates: $6.'))) }],
        }),
      ),
    })
  })

  it('leaves a link’s words and address to replaceLinks', () => {
    const inText = doc(paragraph(linkNode('Rentals', 'https://example.com/rentals')))
    expect(problemOf(inText, ['Rentals', 'Skates'])).toContain('replaceLinks')
    expect(problemOf(inText, ['example.com', 'example.org'])).toContain('not in the current text')
    const inBlock = doc(steps('Pay.', { linkLabel: 'Sign up', linkUrl: '/join' }))
    expect(problemOf(inBlock, ['Sign up', 'Join'])).toContain('replaceLinks')
    expect(problemOf(inBlock, ['/join', '/x'])).toContain('not in the current text')
  })

  it('never finds a setting, a code sample or a block’s name', () => {
    const content = doc(
      block('c1', {
        blockType: 'code',
        language: 'css',
        code: 'a { }',
        blockName: 'picture: rink',
      }),
      block('t1', {
        blockType: 'timeline',
        entries: [{ id: 'e1', status: 'next', title: 'Vote' }],
      }),
    )
    for (const words of ['css', 'a { }', 'rink', 'next', 'timeline', 'e1']) {
      expect(problemOf(content, [words, 'x'])).toContain('not in the current text')
    }
  })

  it('changes several places in one line, each read as it was before the call', () => {
    const content = doc(paragraph(text('Adults $5, kids $3.')))
    expect(change(content, ['$5', '$3.50'], ['$3.', '$2.'])).toEqual({
      content: doc(paragraph(text('Adults $3.50, kids $2.'))),
    })
    expect(problemOf(content, ['Adults $5', 'All $5'], ['$5, kids', '$6, kids'])).toContain(
      '#2 overlaps',
    )
  })

  it('takes the new words as they are, a $ pattern or Markdown included', () => {
    const content = doc(paragraph(text('Free today.')))
    expect(change(content, ['Free', '$& **$1**'])).toEqual({
      content: doc(paragraph(text('$& **$1** today.'))),
    })
  })

  it('refuses to make, break or rename a picture line', () => {
    const content = doc(paragraph(text('[picture: rink]')), paragraph(text('See the ice.')))
    expect(problemOf(content, ['rink', 'pond'])).toBe(PICTURE_LINE)
    expect(problemOf(content, ['[picture', '[photo'])).toBe(PICTURE_LINE)
    expect(problemOf(content, ['the ice', '[picture: pond]'])).toBe(PICTURE_LINE)
  })

  it('reads anything that is not a document as having no words', () => {
    expect(problemOf(null, ['$5', '$6'])).toContain('not in the current text')
  })
})
