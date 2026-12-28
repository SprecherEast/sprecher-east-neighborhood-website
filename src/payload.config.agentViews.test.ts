import type { MCPPluginConfig } from '@payloadcms/plugin-mcp'
import type * as mcpPluginModule from '@payloadcms/plugin-mcp'
import type { PayloadRequest, SanitizedConfig } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { SYSTEM_FIELDS } from '@/platform/payload/previewCopy/classification'
import { loadConfig } from '@/platform/payload/testing/accessHarness'
import { createFieldWalker, type FieldNode } from '@/platform/payload/testing/configFields'

/**
 * Every field an AI agent can read, in one place (#1938). Each owner declares the agent view of its
 * own content, so this test holds the whole picture: it takes the options `payload.config.ts`
 * really gives the MCP plugin, answers each collection's call with a document that fills every
 * field the loaded config has, and compares what is left with the list below. A field added to any
 * view, or a collection offered to agents, fails here until the list is changed on purpose, which
 * is a change to a privacy control and needs its own security review.
 */
const READABLE: Readonly<Record<string, readonly string[]>> = {
  events: [
    'id',
    'title',
    'slug',
    'date',
    'timeStart',
    'timeEnd',
    'cancelled',
    'categories',
    'locationType',
    'locationName',
    'locationAddress',
    'mapsUrl',
    'registrationUrl',
    'description',
    '_status',
    'moderationStatus',
    'sourceName',
    'sourceUrl',
    'externalId',
    'contentHash',
    'audience',
    'createdAt',
    'updatedAt',
  ],
  posts: [
    'id',
    'title',
    'slug',
    'categories',
    'publishedAt',
    // "Current until", so an agent can tell current news from Past news (#1817)
    'activeUntil',
    'meta.title',
    'meta.description',
    '_status',
    'moderationStatus',
    'sourceName',
    'sourceUrl',
    'externalId',
    'contentHash',
    'audience',
    'createdAt',
    'updatedAt',
  ],
  categories: ['id', 'title', 'slug', 'parent'],
  'agent-runs': [
    'id',
    'runId',
    'agent',
    'agentName',
    'pipelineVersion',
    'repoCommit',
    'status',
    'startedAt',
    'finishedAt',
    'sourcesChecked.id',
    'sourcesChecked.sourceId',
    'sourcesChecked.fetchStrategy',
    'sourcesChecked.cursor',
    'sourcesChecked.status',
    'sourcesChecked.error',
    'counts.seen',
    'counts.proposed',
    'counts.updates',
    'counts.rejected',
    'counts.duplicates',
    'counts.needsReview',
    'counts.deferred',
    'errors',
    'cost.inputTokens',
    'cost.outputTokens',
    'cost.usd',
    'report',
    'publisherDecisions',
    'createdAt',
    'updatedAt',
  ],
}

/**
 * The operations the plugin offers on each collection, the most any credential can be given: its
 * scopes only narrow them. Agents never update or delete content through the plugin's own tools.
 */
const OPERATIONS = {
  events: { find: true },
  posts: { find: true },
  categories: { find: true },
  'agent-runs': { find: true, create: true, update: true },
}

/** Collections that hold people's accounts, sign-ups, messages, confirmations, contacts or keys. */
const PERSONAL_COLLECTIONS = [
  'users',
  'team-members',
  'passkeys',
  'passkey-challenges',
  'social-link-requests',
  'email-confirmations',
  'forms',
  'form-submissions',
  'payload-mcp-api-keys',
  'oauth-clients',
  'oauth-tokens',
  'payload-preferences',
  'payload-locked-documents',
]

/** A run names the agent account that made it, by id alone. */
const NAMED_BY_ID_ALONE = ['agent-runs.agent']

/** What every linked document in a sample holds; only its id may reach an agent. */
const PERSON = { id: 'linked', name: 'Private Person', email: 'person@example.com', createdAt: 'x' }
const UNDECLARED = 'notDeclaredAnywhere'

let given: MCPPluginConfig | undefined
vi.mock('@payloadcms/plugin-mcp', async (importOriginal) => {
  const real = await importOriginal<typeof mcpPluginModule>()
  return {
    ...real,
    mcpPlugin: (options: MCPPluginConfig) => {
      given = options
      return real.mcpPlugin(options)
    },
  }
})

type Doc = Record<string, unknown>

let config: SanitizedConfig
let walker: ReturnType<typeof createFieldWalker>
let offered: NonNullable<MCPPluginConfig['collections']>

beforeAll(async () => {
  config = await loadConfig()
  walker = createFieldWalker({ collections: config.collections, blocks: config.blocks })
  offered = given?.collections ?? {}
}, 60_000)

const fieldsOf = (slug: string): FieldNode[] => {
  const collection = config.collections.find((c) => c.slug === slug)
  if (!collection) throw new Error(`${slug} is not in the config`)
  return walker.topLevelFields(collection.fields as FieldNode[])
}

/** A value for a field, with every field inside it filled too. */
function sample(field: FieldNode): unknown {
  const inside = () => sampleOf(walker.topLevelFields(walker.children(field)))
  switch (field.type) {
    case 'relationship':
    case 'upload':
      return PERSON
    case 'join':
      return { docs: [PERSON] }
    case 'array':
      return [inside()]
    case 'group':
      return inside()
    default:
      // A named tab has fields and no type; anything else is a plain value
      return field.type === undefined || field.type === 'tab' ? inside() : 'sample'
  }
}
const sampleOf = (fields: FieldNode[]): Doc =>
  Object.fromEntries(fields.map((field) => [field.name, sample(field)]))

/** A document of the collection with every field filled, and one no collection has. */
const fullDocument = (slug: string): Doc => ({
  ...Object.fromEntries(SYSTEM_FIELDS.map((name) => [name, 'sample'])),
  ...sampleOf(fieldsOf(slug)),
  [UNDECLARED]: 'sample',
})

/** The text an agent gets for a result, or null when the collection is not offered to agents. */
function answer(slug: string, result: Doc): string | null {
  const collection = offered[slug as keyof typeof offered]
  if (!collection) return null
  const raw = { content: [{ type: 'text', text: `Heading\n${JSON.stringify(result)}` }] }
  const response = collection.overrideResponse?.(raw, result, {} as PayloadRequest) ?? raw
  return response.content.map((part) => part.text).join('\n')
}

/** The path of every value in what an agent reads, a list's rows named by the list. */
function pathsOf(value: unknown, at = ''): string[] {
  if (Array.isArray(value)) return value.flatMap((row) => pathsOf(row, at))
  if (typeof value !== 'object' || value === null) return [at]
  return Object.entries(value).flatMap(([key, inner]) => pathsOf(inner, at ? `${at}.${key}` : key))
}

const readable = (slug: string, text: string | null): string[] =>
  text === null ? [] : pathsOf(JSON.parse(text.split('\n').at(-1) ?? '')).sort()

const everySlug = () => config.collections.map((c) => c.slug)

/** What in these fields holds or points at a person: an email field, a telling name, a link. */
const personalFields = (slug: string, names: readonly string[]): string[] =>
  fieldsOf(slug)
    .filter((field) => names.includes(field.name ?? ''))
    .filter((field) =>
      [field, ...walker.descendants(field)].some(
        (node) =>
          node.type === 'email' ||
          /e-?mail|phone|author|password|submitter/i.test(node.name ?? '') ||
          walker.targets(node).some((target) => PERSONAL_COLLECTIONS.includes(target)),
      ),
    )
    .map((field) => `${slug}.${field.name}`)

describe('what an AI agent can read, over the loaded config', () => {
  const pinned = (slug: string) => [...(READABLE[slug] ?? [])].sort()

  it('is exactly the pinned fields, for every collection, in a single answer and in a list', () => {
    expect(everySlug()).toEqual(expect.arrayContaining(Object.keys(READABLE)))
    for (const slug of everySlug()) {
      const doc = fullDocument(slug)
      expect(readable(slug, answer(slug, doc)), slug).toEqual(pinned(slug))
      expect(readable(slug, answer(slug, { docs: [doc], totalDocs: 1 })), slug).toEqual(
        pinned(slug),
      )
    }
    // A field type or editor the walk doesn't know could hide a field from this test
    expect(walker.drainProblems()).toEqual([])
  })

  it('covers every collection the plugin offers, each with exactly its pinned operations', () => {
    expect(Object.keys(offered).sort()).toEqual(Object.keys(READABLE).sort())
    const operations = Object.entries(offered).map(([slug, { enabled }]) => [slug, enabled])
    expect(Object.fromEntries(operations)).toEqual(OPERATIONS)
    expect(given?.globals).toBeUndefined()
    expect(given?.experimental).toBeUndefined()
  })

  it('leaves out a field no view declares, and anything of a linked document but its id', () => {
    for (const slug of Object.keys(offered)) {
      const text = answer(slug, fullDocument(slug))
      expect(text, slug).not.toContain(UNDECLARED)
      expect(text, slug).not.toMatch(/Private Person|person@example\.com/)
    }
  })
})

describe('what an AI agent may never read', () => {
  it('is any collection of accounts, sign-ups, contact messages, confirmations or keys', () => {
    // Each is a real collection, so a renamed one can't slip out of this list
    expect(everySlug()).toEqual(expect.arrayContaining(PERSONAL_COLLECTIONS))
    for (const slug of PERSONAL_COLLECTIONS) expect(answer(slug, fullDocument(slug))).toBeNull()
  })

  it('is a field that holds or points at a person, but for the account id on a run', () => {
    const found = Object.keys(offered).flatMap((slug) => {
      const names = readable(slug, answer(slug, fullDocument(slug))).map((p) => p.split('.')[0])
      return personalFields(slug, names)
    })
    expect(found).toEqual(NAMED_BY_ID_ALONE)
    // The check sees the fields it is there for
    expect(personalFields('posts', ['authors', 'title'])).toEqual(['posts.authors'])
  })
})
