import { describe, expect, it } from 'vitest'

import { LINK_HOLD, PUBLISHER_HOLD } from '../../domain/autoPublish'
import { HOLD } from '../../domain/publishRule'
import {
  bodyOf,
  EVENT,
  expectHeld,
  internalLinkNode,
  LIBRARY_PICTURE,
  linkNode,
  LINKED_PAGE,
  OTHER_PICTURE,
  POST,
  publisherHarness,
  SITE,
} from '../../testing/publisherHarness'

/*
 * The publisher's checks of the item itself (#1976), each taken away in turn from a draft with
 * every condition in place: the publish rule's kind, categories and source, the pictures, an
 * event's lead time, a text that reads as Markdown, and last its links, checked now. The review's
 * own checks: `publishReviewedDrafts.test.ts`.
 */

describe('the publish rule’s kind, categories and source', () => {
  it('holds a category that is not on the list', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    h.settings.categories = ['library']
    await expectHeld(h, id, HOLD.category)
  })

  it.each([
    ['no source name', { sourceName: '' }, HOLD.source],
    ['a source that is not official', { externalId: 'blog:1' }, HOLD.untrusted],
    ['a source always held', { externalId: 'madison-police-incident-reports:1' }, HOLD.alwaysHeld],
    ['a link off its source', { sourceUrl: 'https://www.cityofmadison.com/news/x' }, HOLD.offSite],
  ])('holds %s', async (_, change, reason) => {
    const h = publisherHarness()
    const id = await h.ready({ ...POST, ...change })
    await expectHeld(h, id, reason)
  })
})

describe('the pictures', () => {
  it('holds an item with no cover, or one from outside the library', async () => {
    const h = publisherHarness()
    await expectHeld(h, await h.ready(POST, { picture: null }), PUBLISHER_HOLD.noPicture)
    const other = publisherHarness()
    await expectHeld(
      other,
      await other.ready(POST, { picture: OTHER_PICTURE }),
      PUBLISHER_HOLD.notLibrary,
    )
  })

  it('holds a link preview that is not the cover', async () => {
    const h = publisherHarness()
    const id = await h.file(POST)
    await h.posts.desk.saveDraft(
      id,
      { coverId: LIBRARY_PICTURE, previewImageId: OTHER_PICTURE },
      { decision: 'Pictures set.', versionOnly: false },
    )
    await h.record(await h.inputFor(id))
    await expectHeld(h, id, PUBLISHER_HOLD.preview)
  })

  it('holds a text that still has a [picture: name] line', async () => {
    const h = publisherHarness()
    const line = { type: 'paragraph', children: [{ type: 'text', text: '[picture: market]' }] }
    const id = await h.ready({ ...POST, body: bodyOf('Text\n\n[picture: market]', line) })
    await expectHeld(h, id, PUBLISHER_HOLD.pictureLine)
  })
})

describe('an event’s lead time and a text that reads as Markdown', () => {
  it('holds an event sooner than the lead time', async () => {
    const h = publisherHarness()
    const id = await h.ready({ ...EVENT, day: '2026-12-16' })
    await expectHeld(h, id, PUBLISHER_HOLD.leadTime, 'events')
  })

  it('holds a text that can’t be written as Markdown, such as a picture in it', async () => {
    const h = publisherHarness()
    const id = await h.ready({ ...POST, body: { root: { children: [] } } as never })
    await expectHeld(h, id, PUBLISHER_HOLD.body)
  })
})

describe('the links, checked now and last', () => {
  it.each(['redirected', 'check-by-hand', 'broken', 'unreachable', 'refused'] as const)(
    'holds an item with a link that is %s',
    async (verdict) => {
      const h = publisherHarness()
      const id = await h.ready()
      h.verdicts.set(LINKED_PAGE, { verdict, error: 'ECONNRESET' })
      await expectHeld(h, id, LINK_HOLD[verdict])
    },
  )

  it('checks a link in a block, and asks nothing when another condition already holds it', async () => {
    const h = publisherHarness()
    const block = { type: 'block', fields: { linkUrl: 'https://www.cityofmadison.com/b' } }
    const id = await h.ready({ ...POST, body: bodyOf('x', linkNode(LINKED_PAGE), block) })
    h.verdicts.set('https://www.cityofmadison.com/b', { verdict: 'broken', status: 404 })
    await expectHeld(h, id, LINK_HOLD.broken)

    const early = publisherHarness()
    const held = await early.ready(POST, { picture: null })
    await expectHeld(early, held, PUBLISHER_HOLD.noPicture)
    expect(early.asked).toEqual([])
  })

  it.each([
    ['a protocol-relative address', '//evil.example/x'],
    ['a backslash after the slash', '/\\evil.example'],
    ['a script', 'javascript:alert(1)'],
    ['a mail address', 'mailto:hi@example.com'],
    ['a bare www name', 'www.example.com'],
  ])('holds an item linking to %s, before any link is asked', async (_, url) => {
    const h = publisherHarness()
    const id = await h.ready({ ...POST, body: bodyOf('x', linkNode(LINKED_PAGE), linkNode(url)) })
    await expectHeld(h, id, PUBLISHER_HOLD.notAnAddress)
    expect(h.asked).toEqual([])
  })

  it('holds an event whose registration link is no web address', async () => {
    const h = publisherHarness()
    const id = await h.file(EVENT)
    await h.events.desk.saveDraft(
      id,
      {
        coverId: LIBRARY_PICTURE,
        previewImageId: LIBRARY_PICTURE,
        registrationUrl: 'tel:+16085550100',
      },
      { decision: 'Pictures and registration set.', versionOnly: false },
    )
    await h.record(await h.inputFor(id, 'events'))
    await expectHeld(h, id, PUBLISHER_HOLD.notAnAddress, 'events')
  })

  it('asks a path on the site at the site’s own address, as it asks a web address', async () => {
    const h = publisherHarness()
    const id = await h.ready({
      ...POST,
      body: bodyOf('x', linkNode(LINKED_PAGE), linkNode('/events/local')),
    })
    expect((await h.pass()).published).toEqual([h.reviewOf(id)?.id])
    expect(h.asked.flat()).toContain(`${SITE}/events/local`)
  })

  it('holds a path on the site that answers with an error', async () => {
    const h = publisherHarness()
    const id = await h.ready({ ...POST, body: bodyOf('x', linkNode('/events/gone')) })
    h.verdicts.set(`${SITE}/events/gone`, { verdict: 'broken', status: 404 })
    await expectHeld(h, id, LINK_HOLD.broken)
  })

  it('holds every link to the site when the site’s own address can’t be read', async () => {
    const h = publisherHarness()
    const id = await h.ready({ ...POST, body: bodyOf('x', linkNode('/events/local')) })
    h.stores.site = { ...h.stores.site, origin: 'localhost:3000' }
    await expectHeld(h, id, PUBLISHER_HOLD.siteAddress)
    expect(h.asked).toEqual([])
  })

  it('asks a link to a published page of the site at that page’s own address', async () => {
    const h = publisherHarness()
    h.sitePages.set('pages:5', '/about')
    const id = await h.ready({ ...POST, body: bodyOf('x', internalLinkNode('pages', 5)) })
    h.verdicts.set(`${SITE}/about`, { verdict: 'broken', status: 404 })
    await expectHeld(h, id, LINK_HOLD.broken)
    expect(h.asked.flat()).toContain(`${SITE}/about`)
  })

  it.each([
    ['a page that is not published', internalLinkNode('posts', 99)],
    ['no page at all', internalLinkNode(null, null)],
  ])('holds a link to the site naming %s, before any link is asked', async (_, node) => {
    const h = publisherHarness()
    const id = await h.ready({ ...POST, body: bodyOf('x', linkNode(LINKED_PAGE), node) })
    await expectHeld(h, id, PUBLISHER_HOLD.notOnSite)
    expect(h.asked).toEqual([])
  })

  it('holds an item the site would not save', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    h.stores.desks.posts = { ...h.posts.desk, publish: async () => ({ status: 'refused' }) }
    await expectHeld(h, id, PUBLISHER_HOLD.notSaved)
  })

  it('asks the desk to publish only the version reviewed, and holds it as stale when the desk finds another', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    const asked: (string | undefined)[] = []
    h.stores.desks.posts = {
      ...h.posts.desk,
      publish: async (_, how) => {
        asked.push(how.version)
        return { status: 'stale' }
      },
    }
    await expectHeld(h, id, PUBLISHER_HOLD.stale)
    expect(asked).toEqual([h.reviewOf(id)?.version])
  })

  it('holds an item saved while its links were asked', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    const { check } = h.stores.links
    h.stores.links = {
      async check(urls) {
        await h.posts.desk.saveDraft(
          id,
          { summary: 'Mid-pass.' },
          { decision: 'Saved.', versionOnly: false },
        )
        return check(urls)
      },
    }
    await expectHeld(h, id, PUBLISHER_HOLD.stale)
  })
})
