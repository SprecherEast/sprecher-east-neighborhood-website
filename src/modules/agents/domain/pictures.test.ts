import { describe, expect, it } from 'vitest'

import {
  libraryManifest,
  markerLinesIn,
  markersIn,
  markerText,
  misplacedLine,
  misplacedLinesIn,
  NOT_A_HELD_DRAFT,
  PICTURE_LINES_LEFT,
  picturesDecision,
  placedMediaIn,
  placedOf,
  placePictures,
  planProblem,
} from './pictures'

/** Pictures on a held draft (#1671): the library, the plan, and placing pictures in the text. */

const text = (value: string) => ({ type: 'text', version: 1, text: value })
const paragraph = (...values: string[]) => ({
  type: 'paragraph',
  version: 1,
  children: values.map(text),
})
const content = (...children: unknown[]) => ({ root: { type: 'root', children } })
const ids = () => {
  let n = 0
  return () => `id-${++n}`
}

describe('libraryManifest', () => {
  const picture = {
    name: 'holiday-trash-pickup',
    file: 'holiday-trash-pickup.jpg',
    alt: 'A drawing.',
    license: 'own',
  }
  const borrowed = {
    ...picture,
    license: 'cc-by',
    credit: 'Jane Doe',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:A.jpg',
  }

  it("accepts our own picture, and anyone else's with its credit and source", () => {
    expect(libraryManifest.safeParse({ pictures: [picture] }).success).toBe(true)
    expect(libraryManifest.safeParse({ pictures: [borrowed] }).success).toBe(true)
  })

  it.each([['credit'], ['sourceUrl']])("refuses anyone else's picture with no %s", (field) => {
    const entry = { ...borrowed, [field]: undefined }
    expect(libraryManifest.safeParse({ pictures: [entry] }).success).toBe(false)
  })

  it.each([
    ['a path for a file', { file: '../secret.jpg' }],
    ['a folder in the file name', { file: 'files/a.jpg' }],
    ['a format Payload does not size', { file: 'a.svg' }],
    ['a name with capitals', { name: 'Holiday' }],
    ['empty alt text', { alt: ' ' }],
    ['an empty credit', { credit: '' }],
    ['an unknown license', { license: 'mine' }],
    ['a link that is not http', { sourceUrl: 'javascript:alert(1)' }],
    ['an unknown field', { url: 'https://example.com/a.jpg' }],
  ])('refuses %s', (_, change) => {
    expect(libraryManifest.safeParse({ pictures: [{ ...picture, ...change }] }).success).toBe(false)
  })

  it('refuses a name or a file listed twice', () => {
    const twice = [picture, { ...picture, file: 'other.jpg' }]
    expect(libraryManifest.safeParse({ pictures: twice }).success).toBe(false)
    const sameFile = [picture, { ...picture, name: 'other' }]
    expect(libraryManifest.safeParse({ pictures: sameFile }).success).toBe(false)
  })
})

describe('markersIn', () => {
  it('reads the marker lines at the top level, spaces and pieces of text aside', () => {
    const body = content(
      paragraph('Intro'),
      paragraph('[picture: a]'),
      paragraph('  [picture:b] '),
      paragraph('[picture: ', 'c]'),
      paragraph('See [picture: d] here'),
      { type: 'list', children: [paragraph('[picture: e]')] },
    )
    expect(markersIn(body)).toEqual(['a', 'b', 'c'])
  })

  it('counts a picture the tool placed as its marker', () => {
    const placed = placePictures(content(paragraph(markerText('a'))), new Map([['a', 1]]), ids())
    expect(markersIn(placed)).toEqual(['a'])
  })

  it('reads nothing from content that is not rich text', () => {
    expect(markersIn(null)).toEqual([])
    expect(markersIn({ root: 'x' })).toEqual([])
  })
})

describe('markerLinesIn and placedMediaIn', () => {
  const placed = placePictures(
    content(paragraph('[picture: rink]'), paragraph('[picture: board]')),
    new Map([['rink', 7]]),
    ids(),
  )

  it('reads only the lines still waiting for their picture', () => {
    expect(markerLinesIn(placed)).toEqual(['board'])
    expect(markerLinesIn(content(paragraph('Words.')))).toEqual([])
  })

  it('reads a waiting line wherever it sits, so none goes live as text (#1848)', () => {
    const nested = content(
      paragraph('[picture: rink]'),
      { type: 'list', children: [{ type: 'listitem', children: [text('[picture: list]')] }] },
      { type: 'quote', children: [text('[picture: quote]')] },
      { type: 'heading', tag: 'h2', children: [text('[picture: heading]')] },
      {
        type: 'block',
        fields: { blockType: 'factTabs', body: content(paragraph('[picture: tab]')) },
      },
    )
    expect(markerLinesIn(nested)).toEqual(['rink', 'list', 'quote', 'heading', 'tab'])
  })

  it('reads the media each placed picture shows, by name', () => {
    expect(placedMediaIn(placed)).toEqual(new Map([['rink', 7]]))
    expect(placedMediaIn(null)).toEqual(new Map())
  })

  it('puts a kept picture back with its media when a new text marks its place', () => {
    const rewritten = content(paragraph('New words.'), paragraph('[picture: rink]'))
    const back = placePictures(rewritten, placedMediaIn(placed), ids())
    expect(placedMediaIn(back)).toEqual(new Map([['rink', 7]]))
    expect(markerLinesIn(back)).toEqual([])
  })
})

describe('misplacedLinesIn', () => {
  it('reads the lines no picture can take the place of: any but a paragraph of the top level', () => {
    const body = content(
      paragraph('[picture: rink]'),
      { type: 'list', children: [{ type: 'listitem', children: [text('[picture: list]')] }] },
      { type: 'quote', children: [text('[picture: quote]')] },
      { type: 'heading', tag: 'h2', children: [text('[picture: heading]')] },
    )
    expect(misplacedLinesIn(body)).toEqual(['list', 'quote', 'heading'])
    expect(misplacedLinesIn(content(paragraph('[picture: rink]')))).toEqual([])
    expect(misplacedLinesIn(null)).toEqual([])
  })
})

describe('the refusals name a step that works (#1848)', () => {
  it('sends a line left in the text to setPictures or to staff, never to take it out alone', () => {
    expect(PICTURE_LINES_LEFT).toMatch(/^Nothing was published/)
    expect(PICTURE_LINES_LEFT).toContain('setPictures')
    expect(PICTURE_LINES_LEFT).toContain('ask staff to take the line out in Admin')
  })

  it('sends a misplaced line to draftRevision on a revision, and to staff on a suggestion', () => {
    const onRevision = misplacedLine('rink', 'published', true)
    expect(onRevision).toMatch(/^Nothing was published: the \[picture: rink\] line sits inside/)
    expect(onRevision).toContain('draftRevision')
    const onSuggestion = misplacedLine('rink', 'changed', false)
    expect(onSuggestion).toMatch(/^Nothing was changed/)
    expect(onSuggestion).toContain('staff')
    expect(onSuggestion).not.toContain('draftRevision')
  })
})

describe('placePictures', () => {
  const body = content(paragraph('Intro'), paragraph('[picture: a]'), paragraph('After'))

  it('turns a marker line into a picture block it can recognise again', () => {
    const placed = placePictures(body, new Map([['a', 7]]), ids()) as ReturnType<typeof content>
    expect(placed.root.children[0]).toEqual(paragraph('Intro'))
    expect(placed.root.children[1]).toEqual({
      type: 'block',
      version: 2,
      format: '',
      fields: { id: 'id-1', blockName: 'picture: a', blockType: 'mediaBlock', media: 7 },
    })
    expect(placedOf(placed.root.children[1])).toBe('a')
    expect(placed.root.children[2]).toEqual(paragraph('After'))
  })

  it('replaces what it placed when run again, and takes it out with no pictures', () => {
    const once = placePictures(body, new Map([['a', 7]]), ids())
    const twice = placePictures(once, new Map([['a', 9]]), ids()) as ReturnType<typeof content>
    expect(twice.root.children).toHaveLength(3)
    expect(twice.root.children[1]).toMatchObject({ fields: { media: 9 } })
    const undone = placePictures(twice, new Map(), ids())
    expect(markersIn(undone)).toEqual(['a'])
    expect(JSON.stringify(undone)).toContain(markerText('a'))
    expect(JSON.stringify(undone)).not.toContain('mediaBlock')
  })

  it('places a picture once, at its first line, and takes a later line for it out (#1848)', () => {
    const twice = content(paragraph('[picture: a]'), paragraph('Middle'), paragraph('[picture: a]'))
    const placed = placePictures(twice, new Map([['a', 7]]), ids()) as ReturnType<typeof content>
    expect(placed.root.children).toHaveLength(2)
    expect(placedOf(placed.root.children[0])).toBe('a')
    expect(placed.root.children[1]).toEqual(paragraph('Middle'))
    expect(markerLinesIn(placed)).toEqual([])
  })

  it('leaves the lines of a picture it does not place, repeated or not', () => {
    const twice = content(paragraph('[picture: a]'), paragraph('[picture: a]'))
    expect(markersIn(placePictures(twice, new Map(), ids()))).toEqual(['a', 'a'])
  })

  it('leaves a picture block an editor added alone', () => {
    const editors = { type: 'block', fields: { blockType: 'mediaBlock', media: 3 } }
    const out = placePictures(content(editors), new Map(), ids()) as ReturnType<typeof content>
    expect(out.root.children[0]).toBe(editors)
  })

  it('leaves content that is not rich text as it is', () => {
    expect(placePictures(null, new Map([['a', 1]]), ids())).toBeNull()
  })
})

describe('planProblem', () => {
  const library = new Set(['a', 'b', 'c'])

  it('accepts a cover alone, a cover with marked pictures, and no pictures', () => {
    expect(planProblem(['a'], library, [])).toBeNull()
    expect(planProblem(['a', 'b'], library, ['b'])).toBeNull()
    expect(planProblem(['a', 'b'], library, ['a', 'b'])).toBeNull()
    expect(planProblem([], library, ['b'])).toBeNull()
  })

  it.each([
    [['x'], [], 'no picture named "x"'],
    [['a', 'a'], [], '"a" is listed twice'],
    [['a', 'b'], [], 'no [picture: b] line'],
    [['a'], ['c'], 'a [picture: c] line, but "c" is not in the list'],
  ])('refuses %j with markers %j', (names, markers, message) => {
    const problem = planProblem(names, library, markers)
    expect(problem).toContain(message)
    expect(problem).toMatch(/^Nothing was changed/)
  })
})

describe('picturesDecision', () => {
  const at = new Date('2026-12-02T08:00:00.000Z')

  it('names the agent account, the time, the cover and the pictures in the text', () => {
    expect(picturesDecision(7, at, ['a', 'b', 'c'])).toBe(
      'Pictures set on request through the AI agent address (agent account 7, ' +
        '2026-12-02T08:00:00.000Z): cover a; in the text: b, c.',
    )
    expect(picturesDecision(7, at, ['a'])).toMatch(/: cover a\.$/)
    expect(picturesDecision(7, at, [])).toMatch(/^Pictures taken out on request/)
  })

  it('never reads as a publish, which only a publish may be taken back from', () => {
    expect(picturesDecision(7, at, ['a'])).not.toMatch(/^Published/)
    expect(NOT_A_HELD_DRAFT).toMatch(/^Nothing was changed/)
  })
})
