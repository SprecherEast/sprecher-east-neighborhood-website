import { describe, expect, it } from 'vitest'

import { internalLinksIn, linksIn, replaceLinksIn } from './replaceLinks'

const text = (value: string, extra: Record<string, unknown> = {}) => ({
  type: 'text',
  version: 1,
  text: value,
  format: 1,
  mode: 'normal',
  style: '',
  detail: 0,
  ...extra,
})
const link = (url: string, label: string, extra: Record<string, unknown> = {}) => ({
  type: 'link',
  version: 3,
  format: '',
  indent: 0,
  direction: 'ltr',
  fields: { linkType: 'custom', url, newTab: true, ...extra },
  children: [text(label)],
})
const paragraph = (...children: unknown[]) => ({ type: 'paragraph', version: 1, children })
const block = (fields: Record<string, unknown>) => ({
  type: 'block',
  version: 2,
  format: '',
  fields: { id: 'b1', blockName: '', ...fields },
})
const doc = (...children: unknown[]) => ({ root: { type: 'root', version: 1, children } })

const OLD = 'https://example.com/old'
const NEW = 'https://example.com/new'

describe('replaceLinksIn', () => {
  it('changes the address of a matching link and nothing else, keeping the other nodes as they are', () => {
    const other = paragraph(text('Plain words '), link('https://example.com/keep', 'keep me'))
    const content = doc(other, paragraph(link(OLD, 'the old page')))
    const { content: out, unmatched } = replaceLinksIn(content, [{ from: OLD, to: NEW }])
    expect(unmatched).toEqual([])
    const changed = out as typeof content
    expect(changed.root.children[0]).toBe(other)
    expect(changed.root.children[1]).toEqual(paragraph(link(NEW, 'the old page')))
    // The input is never changed
    expect(content.root.children[1]).toEqual(paragraph(link(OLD, 'the old page')))
  })

  it('changes the words of a link and keeps the formatting of its first text', () => {
    const { content } = replaceLinksIn(doc(paragraph(link(OLD, 'old words'))), [
      { from: OLD, to: OLD, text: 'New words' },
    ])
    expect(content).toEqual(doc(paragraph(link(OLD, 'New words'))))
  })

  it('changes every link with that address, in nested lists and quotes', () => {
    const nested = { type: 'list', children: [{ type: 'listitem', children: [link(OLD, 'one')] }] }
    const { content } = replaceLinksIn(doc(nested, paragraph(link(OLD, 'two'))), [
      { from: OLD, to: NEW },
    ])
    expect(JSON.stringify(content)).not.toContain(OLD)
    expect(JSON.stringify(content).split(NEW)).toHaveLength(3)
  })

  it('changes the link a block field holds, keeping its words unless new ones are given', () => {
    const steps = block({
      blockType: 'steps',
      steps: [{ heading: 'Join', linkLabel: 'Sign up', linkUrl: OLD, id: 's1' }],
    })
    const kept = replaceLinksIn(doc(steps), [{ from: OLD, to: NEW }])
    expect(kept.content).toEqual(
      doc(
        block({
          blockType: 'steps',
          steps: [{ heading: 'Join', linkLabel: 'Sign up', linkUrl: NEW, id: 's1' }],
        }),
      ),
    )
    const worded = replaceLinksIn(doc(steps), [{ from: OLD, to: NEW, text: 'Pick your meeting' }])
    expect(JSON.stringify(worded.content)).toContain('"linkLabel":"Pick your meeting"')
  })

  it('reaches a link deep inside a block, such as a fact tab’s timeline', () => {
    const tabs = block({
      blockType: 'factTabs',
      tabs: [{ panel: [{ blockType: 'timeline', entries: [{ title: 'A', linkUrl: OLD }] }] }],
    })
    const { content } = replaceLinksIn(doc(tabs), [{ from: OLD, to: NEW }])
    expect(JSON.stringify(content)).toContain(NEW)
    expect(JSON.stringify(content)).not.toContain(OLD)
  })

  it('reaches a chart source, a bill share note and a link inside a section tab or banner text', () => {
    const inTabs = block({
      blockType: 'sectionTabs',
      tabs: [{ label: 'A', content: doc(paragraph(link(OLD, 'tab link'))) }],
    })
    const banner = block({ blockType: 'banner', content: doc(paragraph(link(OLD, 'banner link'))) })
    const chart = block({
      blockType: 'chart',
      sources: [{ id: 'c1', linkLabel: 'Source', linkUrl: OLD }],
    })
    const bill = block({
      blockType: 'billShare',
      notes: [{ id: 'n1', linkLabel: 'Note', linkUrl: OLD }],
    })
    const { content, unmatched } = replaceLinksIn(doc(inTabs, banner, chart, bill), [
      { from: OLD, to: NEW },
    ])
    expect(unmatched).toEqual([])
    expect(JSON.stringify(content)).not.toContain(OLD)
    expect(JSON.stringify(content).split(NEW)).toHaveLength(5)
  })

  it('returns a figure, a media block and an upload node as the same objects', () => {
    const figure = block({ blockType: 'figure', image: 12, caption: 'A view' })
    const media = block({ blockType: 'mediaBlock', media: 7 })
    const upload = { type: 'upload', value: 3, relationTo: 'media' }
    const { content } = replaceLinksIn(doc(figure, media, paragraph(link(OLD, 'x')), upload), [
      { from: OLD, to: NEW },
    ])
    const [f, m, , u] = (content as ReturnType<typeof doc>).root.children
    expect(f).toBe(figure)
    expect(m).toBe(media)
    expect(u).toBe(upload)
  })

  it('shows the new address on an autolink unless new words are given', () => {
    const auto = { ...link(OLD, OLD), type: 'autolink' }
    const kept = replaceLinksIn(doc(paragraph(auto)), [{ from: OLD, to: NEW }]).content
    expect(kept).toEqual(doc(paragraph({ ...link(NEW, NEW), type: 'autolink' })))
    const worded = replaceLinksIn(doc(paragraph(auto)), [{ from: OLD, to: NEW, text: 'Here' }])
    expect(JSON.stringify(worded.content)).toContain('"text":"Here"')
  })

  it('does not touch an address that appears as plain text, in another field or only in part', () => {
    const content = doc(
      paragraph(text(OLD)),
      block({ blockType: 'code', code: OLD, language: 'css' }),
      paragraph(link(`${OLD}/page`, 'longer')),
      paragraph(link(OLD, 'internal', { linkType: 'internal' }), { type: 'upload', value: OLD }),
      paragraph(link(OLD, 'the one')),
    )
    const { content: out, unmatched } = replaceLinksIn(content, [{ from: OLD, to: NEW }])
    // Only the one custom link with exactly that address matches
    expect(JSON.stringify(out).split(NEW)).toHaveLength(2)
    expect(JSON.stringify(out)).toContain(`"text":"${OLD}"`)
    expect(JSON.stringify(out)).toContain(`"code":"${OLD}"`)
    expect(unmatched).toEqual([])
  })

  it('lists the replacements that match nothing, by position, and applies the rest', () => {
    const { content, unmatched } = replaceLinksIn(doc(paragraph(link(OLD, 'x'))), [
      { from: 'https://example.com/missing', to: NEW },
      { from: OLD, to: NEW },
    ])
    expect(unmatched).toEqual([0])
    expect(JSON.stringify(content)).toContain(NEW)
  })

  it('matches each link by its address as it was before, in one pass, so a result is never replaced again', () => {
    const { content } = replaceLinksIn(doc(paragraph(link(OLD, 'x'), link(NEW, 'y'))), [
      { from: OLD, to: NEW },
      { from: NEW, to: 'https://example.com/third' },
    ])
    const urls = [...JSON.stringify(content).matchAll(/"url":"([^"]+)"/g)].map((m) => m[1])
    expect(urls).toEqual([NEW, 'https://example.com/third'])
  })

  it('reads anything that is not a document as having no links', () => {
    expect(replaceLinksIn(null, [{ from: OLD, to: NEW }])).toEqual({
      content: null,
      unmatched: [0],
      repeated: [],
    })
  })
})

describe('linksIn (#1976)', () => {
  it('lists every address the text links to, in blocks and lists too, each once, in order', () => {
    const content = doc(
      paragraph(text('See '), link(OLD, 'the page'), text(' and '), link(NEW, 'the other')),
      {
        type: 'list',
        version: 1,
        children: [{ type: 'listitem', children: [link(OLD, 'again')] }],
      },
      block({
        blockType: 'factTabs',
        tabs: [{ linkUrl: 'https://example.com/tab', linkLabel: 'Tab' }],
      }),
      paragraph({
        ...link('', 'autolinked'),
        type: 'autolink',
        fields: { url: 'http://a.example/' },
      }),
    )
    expect(linksIn(content)).toEqual([OLD, NEW, 'https://example.com/tab', 'http://a.example/'])
  })

  it('leaves out a link to one of the site’s own documents, and finds none in plain text', () => {
    const internal = link('', 'our page', { linkType: 'internal', url: undefined })
    expect(linksIn(doc(paragraph(internal, text('https://example.com/not-a-link'))))).toEqual([])
    expect(linksIn(null)).toEqual([])
  })
})

describe('internalLinksIn (#1976)', () => {
  const internal = (doc: unknown) =>
    link('', 'our page', { linkType: 'internal', url: undefined, doc })

  it('names each document of the site the text links to, once, by its collection and id', () => {
    const content = doc(
      paragraph(internal({ relationTo: 'posts', value: 7 }), link(OLD, 'elsewhere')),
      paragraph(internal({ relationTo: 'pages', value: { id: 3, slug: 'about' } })),
      paragraph(internal({ relationTo: 'posts', value: 7 })),
    )
    expect(internalLinksIn(content)).toEqual([
      { collection: 'posts', id: '7' },
      { collection: 'pages', id: '3' },
    ])
  })

  it('gives a link that names no document as one with no collection or id, so it never passes', () => {
    const content = doc(paragraph(internal(null), internal({ relationTo: 'posts' })))
    expect(internalLinksIn(content)).toEqual([{ collection: null, id: null }])
    expect(internalLinksIn(doc(paragraph(link(OLD, 'a web address'))))).toEqual([])
  })
})
