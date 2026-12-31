import type { SEOPluginConfig } from '@payloadcms/plugin-seo/types'
import type * as seoPluginModule from '@payloadcms/plugin-seo'
import type { SanitizedConfig } from 'payload'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { loadConfig } from '@/platform/payload/testing/accessHarness'

/**
 * What the admin's SEO tab fills in (#2136): the title and the address made by the functions
 * `payload.config.ts` really gives the SEO plugin, over the loaded config's collections.
 */

const given = vi.hoisted(() => ({ options: undefined as unknown }))

vi.mock('@payloadcms/plugin-seo', async (importOriginal) => {
  const actual = await importOriginal<typeof seoPluginModule>()
  return {
    ...actual,
    seoPlugin: (options: SEOPluginConfig) => {
      given.options = options
      return actual.seoPlugin(options)
    },
  }
})

const SITE = 'https://site.example'

let config: SanitizedConfig

beforeAll(async () => {
  config = await loadConfig()
}, 60_000)

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SERVER_URL', SITE)
})

const argsFor = (collection: string, doc: { title?: string; slug?: string }) => ({
  doc,
  collectionConfig: config.collections.find(({ slug }) => slug === collection),
})

const titleOf = (collection: string, doc: { title?: string }) => {
  const { generateTitle } = given.options as SEOPluginConfig
  return generateTitle?.(argsFor(collection, doc) as never)
}

const addressOf = (collection: string, doc: { slug?: string }) => {
  const { generateURL } = given.options as SEOPluginConfig
  return generateURL?.(argsFor(collection, doc) as never)
}

describe('the SEO tab’s generated title and address', () => {
  it.each([
    ['a page', 'pages', 'About', 'about', `${SITE}/about`],
    // The home page is served at `/`, but the address generated here has always named its slug
    ['the home page', 'pages', 'Home', 'home', `${SITE}/home`],
    ['a post', 'posts', 'Road work', 'road-work', `${SITE}/posts/road-work`],
    ['an event', 'events', 'Picnic', 'picnic', `${SITE}/events/picnic`],
  ])('for %s', (_name, collection, title, slug, address) => {
    expect(titleOf(collection, { title })).toBe(title)
    expect(addressOf(collection, { slug })).toBe(address)
  })

  it('is the site’s name and address for a document with no title or slug yet', () => {
    expect(titleOf('pages', {})).toBe('Sprecher East')
    expect(addressOf('posts', {})).toBe(SITE)
  })
})
