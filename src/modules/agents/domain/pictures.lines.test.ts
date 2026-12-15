import { describe, expect, it } from 'vitest'

import {
  block,
  heading,
  type LexicalNode,
  p,
  paragraph,
  root,
  text,
} from '@/platform/lib/lexicalNodes'

import {
  markerLinesIn,
  misplacedLine,
  misplacedLinesIn,
  PICTURE_LINES_LEFT,
  placePictures,
} from './pictures'

/*
 * Picture lines no picture can take the place of (#1848): a `[picture: name]` anywhere but a
 * paragraph of its own at the top level, and the answers that refuse one. Placing pictures is in
 * `pictures.test.ts`.
 */

const node = (type: string, children: LexicalNode[], extra: object = {}): LexicalNode => ({
  type,
  version: 1,
  children,
  ...extra,
})

describe('misplacedLinesIn', () => {
  it('reads the lines no picture can take the place of: any but a paragraph of the top level', () => {
    const body = root([
      p('[picture: rink]'),
      node('list', [node('listitem', [text('[picture: list]')])]),
      node('quote', [text('[picture: quote]')]),
      heading('h2', '[picture: heading]'),
    ])
    expect(misplacedLinesIn(body)).toEqual(['list', 'quote', 'heading'])
    expect(misplacedLinesIn(root([p('[picture: rink]')]))).toEqual([])
    expect(misplacedLinesIn(null)).toEqual([])
  })

  it('finds a line that shares its paragraph with other text, wherever the run sits', () => {
    const body = root([
      // A hard break: Shift+Enter in Admin, or two spaces at the end of a Markdown line
      paragraph(text('Intro'), { type: 'linebreak', version: 1 }, text('[picture: hard]')),
      // No blank line around it: Markdown merges the lines into one paragraph
      p('Intro [picture: merged] After'),
      // Formatting splits a line into runs
      paragraph(text('Before [picture: '), text('split] after')),
      node('list', [node('listitem', [text('[ ] [picture: check]')], { checked: false })], {
        listType: 'check',
      }),
      block('c', { blockType: 'chart', title: 'See [picture: field]' }),
      p('[picture: rink]'),
    ])
    expect(misplacedLinesIn(body)).toEqual(['hard', 'merged', 'split', 'check', 'field'])
    expect(markerLinesIn(body)).toEqual(['hard', 'merged', 'split', 'check', 'field', 'rink'])
  })

  it('leaves the block a picture took the place of, and words that only look alike', () => {
    const placed = placePictures(root([p('[picture: rink]')]), new Map([['rink', 7]]), () => 'x')
    expect(misplacedLinesIn(placed)).toEqual([])
    expect(misplacedLinesIn(root([p('A picture: rink, and [pictures] of it.')]))).toEqual([])
  })
})

describe('the refusals name a step that works', () => {
  it('sends a line left in the text to setPictures or to staff, never to take it out alone', () => {
    expect(PICTURE_LINES_LEFT).toMatch(/^Nothing was published/)
    expect(PICTURE_LINES_LEFT).toContain('setPictures')
    expect(PICTURE_LINES_LEFT).toContain('ask staff to take the line out in Admin')
  })

  it('sends a misplaced line to draftRevision on a revision, and to staff on a suggestion', () => {
    const onRevision = misplacedLine('rink', 'published', true)
    expect(onRevision).toMatch(/^Nothing was published: the \[picture: rink\] line /)
    expect(onRevision).toContain('draftRevision')
    const onSuggestion = misplacedLine('rink', 'changed', false)
    expect(onSuggestion).toMatch(/^Nothing was changed/)
    expect(onSuggestion).toContain('staff')
    expect(onSuggestion).not.toContain('draftRevision')
  })

  it('says plainly how to place the line, and names no place the text can’t have', () => {
    for (const answer of [
      misplacedLine('a', 'changed', true),
      misplacedLine('a', 'changed', false),
    ]) {
      expect(answer).toContain('on its own line, with a blank line before and after')
      expect(answer).not.toContain('quote')
    }
  })
})
