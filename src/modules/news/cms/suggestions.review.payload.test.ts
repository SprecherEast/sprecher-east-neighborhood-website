import { describe, expect, it, vi } from 'vitest'

import type { RichTextValue } from '@/platform/lib'
import { paragraph } from '@/platform/payload/testing/inMemoryPayload'
import { postSuggestionCases } from '@/platform/payload/testing/suggestionHarness'

import { postSuggestions } from './suggestions'

// A published item refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/*
 * What the review desk reads of a waiting draft that the contract suite leaves to each store
 * (#2041), on real Payload (in-memory SQLite) with an agent account as the caller: the version
 * token against autosaves, saves that land while it is read and saves stamped with the same time,
 * content staff wrote themselves, and a body Payload can't write whole as Markdown. The queue's
 * reads are beside it, in `suggestions.queue.payload.test.ts`.
 */

const { harness, store, stored, savedAtOneTime, publishedOverDraft } =
  postSuggestionCases(postSuggestions)

/** The title of the staff draft a publish goes over. */
const DRAFT_TITLE = 'Draft before the publish'

/** Staff's autosave of the item's draft: Payload rewrites its latest version in place. */
const autosave = (id: string, title: string) =>
  harness().payload.update({
    collection: 'posts',
    id: Number(id),
    data: { title },
    draft: true,
    autosave: true,
    depth: 0,
    overrideAccess: true,
  })

/** Runs `meanwhile` after each of the next `times` reads of the version history, or every one. */
function saveWhileHistoryIsRead(meanwhile: () => Promise<unknown>, times = Infinity) {
  const findVersions = harness().payload.findVersions.bind(harness().payload)
  let left = times
  return vi.spyOn(harness().payload, 'findVersions').mockImplementation(async (args) => {
    const answer = await findVersions(args)
    if (left > 0) {
      left -= 1
      await meanwhile()
    }
    return answer
  })
}

/**
 * Payload's draft read giving `doc` for the next `times` reads, or every one: what it gives once a
 * publish's version is marked latest but the older draft not yet unmarked, or, until the next save,
 * when another draft save lands between the publish's live row and its version.
 */
function draftReadGives(doc: object, times = Infinity) {
  const findByID = harness().payload.findByID.bind(harness().payload)
  let left = times
  return vi.spyOn(harness().payload, 'findByID').mockImplementation(async (args) => {
    if (!args.draft || left <= 0) return findByID(args)
    left -= 1
    return doc as Awaited<ReturnType<typeof findByID>>
  })
}

describe('the version a draft was read at', () => {
  it('changes with each autosave, though Payload rewrites its latest version in place', async () => {
    const id = await stored(false)
    const { desk } = await store()
    const save = (title: string) => autosave(id, title)
    const versionNow = async () => (await desk.read(id))?.state.latestVersion

    await save('First edit')
    const first = await versionNow()
    await save('Second edit')
    const second = await versionNow()

    expect(first).toEqual(expect.any(String))
    expect(second).toEqual(expect.any(String))
    expect(second).not.toBe(first)
  })

  it('matches the content read with it, when a save lands between the reads', async () => {
    const id = await stored(false)
    const { desk } = await store()
    const spy = saveWhileHistoryIsRead(() => autosave(id, 'Saved meanwhile'), 1)

    const item = await desk.read(id).finally(() => spy.mockRestore())
    const settled = await desk.read(id)

    expect(settled?.state.title).toBe('Saved meanwhile')
    expect(item?.state).toEqual(settled?.state)
  })

  it('is null, as is the version before it, when saves keep landing between the reads', async () => {
    const id = await stored(false)
    const { desk } = await store()
    let saves = 0
    const spy = saveWhileHistoryIsRead(() => autosave(id, `Save ${++saves}`))

    const item = await desk.read(id).finally(() => spy.mockRestore())

    expect(saves).toBeGreaterThan(0)
    expect(item?.state).toMatchObject({
      latestVersion: null,
      previousVersionKnown: false,
      previousDecision: null,
    })
  })

  it('is null, as is the version before it, when the two latest saves have the same time', async () => {
    const id = await stored(false)
    const { desk } = await store()
    await savedAtOneTime(id, ['Tie A', 'Tie B'])

    const item = await desk.read(id)

    // Payload can't tell which of the two is the latest, so neither is bound to the content read
    expect(item?.state).toMatchObject({
      latestVersion: null,
      previousVersionKnown: false,
      previousDecision: null,
    })
  })

  it('is null, as is the version before it, when the draft read gives an older draft than the publish after it', async () => {
    const { id, draft } = await publishedOverDraft(DRAFT_TITLE)
    const spy = draftReadGives(draft)

    const item = await (await store()).desk.read(id).finally(() => spy.mockRestore())

    // The publish is the latest version, so its token must not come with the draft's content
    expect(item?.state).toMatchObject({
      title: DRAFT_TITLE,
      latestVersion: null,
      previousVersionKnown: false,
      previousDecision: null,
    })
  })

  it('reads again and matches the publish, when the draft read gives the older draft once', async () => {
    const { id, draft } = await publishedOverDraft(DRAFT_TITLE)
    const { desk } = await store()
    const spy = draftReadGives(draft, 1)

    const item = await desk.read(id).finally(() => spy.mockRestore())
    const settled = await desk.read(id)

    expect(settled?.state.latestStatus).toBe('published')
    expect(settled?.state.latestVersion).toEqual(expect.any(String))
    expect(item?.state).toEqual(settled?.state)
  })

  it('is null, as is the version before it, when the history cannot be read', async () => {
    const id = await stored(false)
    const { desk } = await store()
    const findVersions = vi
      .spyOn(harness().payload, 'findVersions')
      .mockRejectedValueOnce(new Error('no history'))

    const item = await desk.read(id).finally(() => findVersions.mockRestore())

    expect(item?.state).toMatchObject({
      latestVersion: null,
      previousVersionKnown: false,
      previousDecision: null,
    })
  })
})

describe('content staff wrote themselves', () => {
  it('names no source or run, and never waits for review', async () => {
    const { id } = await harness().payload.create({
      collection: 'posts',
      data: { title: 'Staff draft', slug: 'staff-draft', content: paragraph('Ours.') },
      draft: true,
      depth: 0,
      overrideAccess: true,
    })
    const { desk } = await store()

    expect((await desk.read(String(id)))?.provenance).toEqual({
      sourceName: null,
      sourceUrl: null,
      externalId: null,
      agentRunId: null,
    })
    expect(await desk.waiting(10)).toEqual([])
  })
})

describe('a body as Markdown', () => {
  it('rejects a body holding a block with no Markdown form, rather than drop it', async () => {
    const { desk } = await store()
    const body = paragraph('Before.') as { root: { children: object[] } }
    body.root.children.push({
      type: 'block',
      version: 2,
      format: '',
      fields: { id: 'b1', blockType: 'banner', blockName: '', style: 'info', content: null },
    })

    await expect(desk.markdownOf(body as unknown as RichTextValue)).rejects.toThrow(
      /no Markdown form/,
    )
  })

  /** A paragraph of text followed by `node`, as the editor stores it. */
  const withNode = (node: object) => {
    const body = paragraph('Before.') as { root: { children: object[] } }
    body.root.children.push(node)
    return body as unknown as RichTextValue
  }
  /** A link to another post, which the editor of a post's body doesn't have. */
  const RELATIONSHIP = {
    type: 'relationship',
    version: 2,
    format: '',
    relationTo: 'posts',
    value: 1,
  }
  const linkTo = (fields: object) =>
    withNode({
      type: 'paragraph',
      version: 1,
      format: '',
      indent: 0,
      direction: null,
      textFormat: 0,
      children: [
        {
          type: 'link',
          version: 3,
          format: '',
          indent: 0,
          direction: null,
          id: 'l1',
          fields: { newTab: false, ...fields },
          children: [
            {
              type: 'text',
              version: 1,
              text: 'the plan',
              format: 0,
              detail: 0,
              mode: 'normal',
              style: '',
            },
          ],
        },
      ],
    })

  it('rejects a link to another page of the site, which it would write with no address', async () => {
    const { desk } = await store()
    const body = linkTo({ linkType: 'internal', doc: { relationTo: 'posts', value: 1 } })

    await expect(desk.markdownOf(body)).rejects.toThrow(/no Markdown form/)
  })

  it('rejects a link with no address', async () => {
    const { desk } = await store()

    await expect(desk.markdownOf(linkTo({ linkType: 'custom', url: '' }))).rejects.toThrow(
      /no Markdown form/,
    )
  })

  it.each(['https://example.org/a plan', 'https://example.org/plan_(draft)'])(
    'rejects a link to %s, an address its Markdown cannot read back',
    async (url) => {
      const { desk } = await store()

      await expect(desk.markdownOf(linkTo({ linkType: 'custom', url }))).rejects.toThrow(
        /no Markdown form/,
      )
    },
  )

  it.each([
    ['a relationship', RELATIONSHIP],
    [
      'an upload',
      {
        type: 'upload',
        version: 3,
        format: '',
        id: 'u1',
        fields: null,
        relationTo: 'media',
        value: 1,
      },
    ],
  ])('rejects a body holding %s it cannot read, rather than write the rest', async (_, node) => {
    const { desk } = await store()

    await expect(desk.markdownOf(withNode(node))).rejects.toThrow(/no Markdown form/)
  })

  it('logs what the converter reported with its stack, for staff to trace', async () => {
    const { desk } = await store()
    const warn = vi.spyOn(harness().payload.logger, 'warn')

    await expect(desk.markdownOf(withNode(RELATIONSHIP))).rejects.toThrow()

    const logged = warn.mock.calls.flatMap(([first]) =>
      typeof first === 'object' && first !== null && 'logged' in first ? first.logged : [],
    )
    warn.mockRestore()
    expect(logged).toEqual([expect.stringMatching(/relationship[\s\S]*\n\s+at /)])
  })
})
