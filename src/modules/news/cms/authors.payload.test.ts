import { GRAPHQL_POST, REST_GET } from '@payloadcms/next/routes'
import type { Payload, SanitizedConfig } from 'payload'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import {
  type Account,
  bootPayload,
  createAccount,
  NO_REVALIDATE,
  paragraph,
  requestAs,
  signIn,
} from '@/platform/payload/testing/inMemoryPayload'

/*
 * What a post says about its authors, on every way it is read (#1880): accounts are private, so a
 * post carries each author's id and name in `populatedAuthors`, in the editors' order, leaves out
 * an author whose account is gone, and gives no other account field to anyone: a visitor over REST
 * or GraphQL, an editor, the site's own Local API reads, a related post's card, or the admin, where
 * the field is hidden and refuses writes. Agents never see authors at all
 * (`src/payload.config.agentAccess.test.ts`). Real requests to Payload on in-memory SQLite.
 */

let payload: Payload
let config: SanitizedConfig
let ana: Account
let ben: Account
let editor: Account

const write = { overrideAccess: true, context: NO_REVALIDATE }
const published = { _status: 'published' as const, content: paragraph('News.') }

/** Exactly what each author shows as: the id as text and the name, nothing else. */
const shown = (...accounts: Account[]) => accounts.map(({ id, name }) => ({ id: String(id), name }))

beforeAll(async () => {
  ;({ payload, config } = await bootPayload())
  editor = await createAccount(payload, 'editor', 'eve')
  ana = await createAccount(payload, 'editor', 'ana')
  ben = await createAccount(payload, 'editor', 'ben')
  const gone = await createAccount(payload, 'editor', 'gone')

  const related = await payload.create({
    collection: 'posts',
    data: { title: 'Related', slug: 'related', authors: [ana.id], ...published },
    ...write,
  })
  const signed = await payload.create({
    collection: 'posts',
    data: {
      title: 'Signed',
      slug: 'signed',
      // Editors' order, with an author whose account is then deleted
      authors: [ben.id, gone.id, ana.id],
      ...published,
    },
    ...write,
  })
  // Picked once the post has an id, as in the admin: the field leaves out the post itself
  await payload.update({
    collection: 'posts',
    id: signed.id,
    data: { relatedPosts: [related.id] },
    ...write,
  })
  await payload.create({
    collection: 'posts',
    data: { title: 'Unsigned', slug: 'unsigned', ...published },
    ...write,
  })
  await payload.create({
    collection: 'posts',
    data: { title: 'Orphaned', slug: 'orphaned', authors: [gone.id], ...published },
    ...write,
  })
  await payload.delete({ collection: 'users', id: gone.id, overrideAccess: true })
}, 60_000)

/** A post's JSON over REST, by slug, as a visitor or with a signed-in account's token. */
async function restPost(slug: string, token?: string) {
  const query = `where[slug][equals]=${slug}&depth=1`
  const request = new Request(`http://localhost:3000/api/posts?${query}`, {
    headers: token ? { Authorization: `JWT ${token}` } : {},
  })
  const response = await REST_GET(Promise.resolve(config))(request, {
    params: Promise.resolve({ slug: ['posts'] }),
  })
  const text = await response.text()
  return { text, post: JSON.parse(text).docs[0] }
}

/** A post's JSON as the site's own Local API reads it for a visitor: access enforced, no user. */
async function localPost(slug: string) {
  const { docs } = await payload.find({
    collection: 'posts',
    where: { slug: { equals: slug } },
    depth: 1,
    overrideAccess: false,
    req: await requestAs(payload),
  })
  return docs[0]
}

afterEach(() => {
  vi.restoreAllMocks()
})

const NO_ACCOUNT_FIELD = /@example\.com|"email"|"role"|"_verified"|"hash"|"salt"/

describe('a post’s authors, as a visitor reads them (#1880)', () => {
  it('over REST: each author’s id and name, in the editors’ order, a deleted one left out', async () => {
    const { text, post } = await restPost('signed')

    expect(post.populatedAuthors).toEqual(shown(ben, ana))
    expect(text).not.toMatch(NO_ACCOUNT_FIELD)
  })

  it('over REST: `authors` gives no account’s fields', async () => {
    const { post } = await restPost('signed')

    for (const author of post.authors) expect(typeof author).not.toBe('object')
  })

  it('over GraphQL: the same names and nothing else of an account', async () => {
    const request = new Request('http://localhost:3000/api/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query:
          '{ Posts(where: { slug: { equals: "signed" } }) { docs { populatedAuthors { id name } } } }',
      }),
    })
    const text = await (await GRAPHQL_POST(Promise.resolve(config))(request)).text()

    expect(JSON.parse(text).data.Posts.docs[0].populatedAuthors).toEqual(shown(ben, ana))
    expect(text).not.toMatch(NO_ACCOUNT_FIELD)
  })

  it('through the site’s Local API reads: the same, which the post page’s byline joins', async () => {
    expect((await localPost('signed')).populatedAuthors).toEqual(shown(ben, ana))
  })

  it('names no one on a post with no authors, or whose only author is gone', async () => {
    expect((await localPost('unsigned')).populatedAuthors).toEqual([])
    expect((await localPost('orphaned')).populatedAuthors).toEqual([])
  })

  it('leaves out only the author whose read fails, and keeps the others’ names', async () => {
    const findByID = payload.findByID.bind(payload)
    vi.spyOn(payload, 'findByID').mockImplementation(((args: Parameters<typeof findByID>[0]) =>
      args.collection === 'users' && String(args.id) === String(ben.id)
        ? Promise.reject(new Error('the read failed'))
        : findByID(args)) as typeof payload.findByID)

    expect((await localPost('signed')).populatedAuthors).toEqual(shown(ana))
  })

  it('gives a related post’s card no authors at all', async () => {
    const [card] = (await localPost('signed')).relatedPosts ?? []

    expect(card).toMatchObject({ slug: 'related' })
    expect(card).not.toHaveProperty('authors')
    expect(card).not.toHaveProperty('populatedAuthors')
  })
})

describe('a post’s authors, as an editor reads them (#1880)', () => {
  it('over REST: the same id and name, and no other account field', async () => {
    const { text, post } = await restPost('signed', await signIn(payload, editor))

    expect(post.populatedAuthors).toEqual(shown(ben, ana))
    expect(text).not.toMatch(NO_ACCOUNT_FIELD)
  })

  it('in the admin: the copied names are hidden and cannot be written', () => {
    const field = payload.collections.posts.config.flattenedFields.find(
      (f) => f.name === 'populatedAuthors',
    )

    expect(field).toMatchObject({ admin: { disabled: true, readOnly: true } })
    expect(field?.access?.update?.({} as never)).toBe(false)
  })
})
