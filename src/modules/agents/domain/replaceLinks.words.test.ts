import { describe, expect, it } from 'vitest'

import {
  block as blockNode,
  boldText,
  linkNode as linkTo,
  paragraph,
  root,
  text,
} from '@/platform/lib/lexicalNodes'

import { replaceLinksIn } from './replaceLinks'

const doc = (...children: Parameters<typeof root>[0]) => root(children)
const link = (url: string, words: string) => linkTo(words, url)
const block = (fields: Record<string, unknown>) => blockNode('b1', fields)

const OLD = 'https://example.com/old'
const NEW = 'https://example.com/new'

describe('replaceLinksIn, by the link’s words (#2208)', () => {
  const steps = block({
    blockType: 'steps',
    steps: [
      { heading: 'Join', linkLabel: 'Sign up', linkUrl: OLD, id: 's1' },
      { heading: 'Read', linkLabel: 'The plan', linkUrl: OLD, id: 's2' },
    ],
  })

  it('changes one of two links with the same address, in the text and in a block', () => {
    const content = doc(paragraph(link(OLD, 'rentals'), link(OLD, 'the map')), steps)
    const inText = replaceLinksIn(content, [{ from: OLD, words: 'the map', to: NEW }])
    expect(inText).toEqual({
      content: doc(paragraph(link(OLD, 'rentals'), link(NEW, 'the map')), steps),
      unmatched: [],
      repeated: [],
    })
    const inBlock = replaceLinksIn(content, [{ from: OLD, words: 'The plan', to: NEW }])
    expect(JSON.stringify(inBlock.content).split(NEW)).toHaveLength(2)
    expect(JSON.stringify(inBlock.content)).toContain(`"linkLabel":"The plan","linkUrl":"${NEW}"`)
  })

  it('gives two links with one address an address each, and new words when asked', () => {
    const { content } = replaceLinksIn(doc(paragraph(link(OLD, 'a'), link(OLD, 'b'))), [
      { from: OLD, words: 'a', to: NEW },
      { from: OLD, words: 'b', to: '/b', text: 'B' },
    ])
    expect(content).toEqual(doc(paragraph(link(NEW, 'a'), link('/b', 'B'))))
  })

  it('reads the words of a link whole, across its formatting', () => {
    const mixed = (url: string) => ({
      ...link(url, ''),
      children: [text('the '), boldText('map')],
    })
    const { content, unmatched } = replaceLinksIn(doc(paragraph(mixed(OLD))), [
      { from: OLD, words: 'the map', to: NEW },
    ])
    expect(unmatched).toEqual([])
    expect(content).toEqual(doc(paragraph(mixed(NEW))))
  })

  it.each([
    ['only part of its words', 'map'],
    ['other quotes than the text has', "the neighbor's map"],
  ])('matches nothing by %s', (_, words) => {
    const content = doc(paragraph(link(OLD, 'the neighbor’s map')))
    expect(replaceLinksIn(content, [{ from: OLD, words, to: NEW }]).unmatched).toEqual([0])
  })

  it('says when several links have that address and those words, a block’s included', () => {
    const twice = doc(paragraph(link(OLD, 'Sign up')), steps)
    expect(replaceLinksIn(twice, [{ from: OLD, words: 'Sign up', to: NEW }]).repeated).toEqual([0])
    // Without words, every link with the address is meant
    expect(replaceLinksIn(twice, [{ from: OLD, to: NEW }]).repeated).toEqual([])
  })
})
