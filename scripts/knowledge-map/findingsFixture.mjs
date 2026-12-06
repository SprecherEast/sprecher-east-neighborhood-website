/**
 * A small repository for the tests of the to-remove findings (#1696): for each new rule of decision
 * 0026, one connection that breaks it and one near miss that does not. Never run in production.
 */
import { TSCONFIG } from './fixture.mjs'

export const TEXTS = {
  'tsconfig.json': TSCONFIG,
  'src/payload-types.ts': 'export type Post = { id: number }\n',
  // G6: the kernel imports Payload (breaks), zod and itself (near misses)
  'src/platform/lib/anchor.ts':
    "import { slug } from 'payload/shared'\nimport { z } from 'zod'\nimport { cn } from './cn'\n",
  'src/platform/lib/cn.ts': 'export const cn = 1\n',
  // G7: the UI kit imports a Payload package (breaks), the kernel and Next.js (near misses)
  'src/platform/ui/AdminBar.tsx':
    "import { AdminBar } from '@payloadcms/admin-bar'\nimport { cn } from '@/platform/lib/cn'\nimport Link from 'next/link'\n",
  // G7: the UI kit imports a platform service (breaks); in the generated registry, marked as generated
  'src/platform/ui/Preview.tsx': "import { documentHref } from '@/platform/payload/documentHref'\n",
  'src/platform/ui/showcaseRegistry.ts': "export { Steps } from '@/platform/richtext/Steps'\n",
  'src/platform/richtext/Steps.tsx': 'export const Steps = 1\n',
  // G9: a platform service reads the generated types (breaks); data/ may (near miss)
  'src/platform/seo/meta.ts': "import type { Post } from '@/payload-types'\n",
  // G10: the app shell imports the adapter kit (breaks); the composition root may (near miss)
  'src/app/sitemap.ts': "import { documentHref } from '@/platform/payload/documentHref'\n",
  'src/payload.config.ts': "import { documentHref } from '@/platform/payload/documentHref'\n",
  'src/platform/payload/documentHref.ts': 'export const documentHref = 1\n',
  'src/platform/service/run.ts': 'export const run = 1\n',
  // L1: a domain file imports a Node built-in (breaks), its own layer and the kernel (near misses)
  'src/modules/news/domain/hash.ts':
    "import { createHash } from 'node:crypto'\nimport { post } from './post'\nimport { cn } from '@/platform/lib/cn'\n",
  'src/modules/news/domain/post.ts': "export const post = { collection: 'posts', id: 1 }\n",
  // L2: Local API arguments in domain/ (breaks); the same in data/ (near miss)
  'src/modules/news/domain/queries.ts':
    "export const byAuthor = (id) => ({ collection: 'posts', where: { author: { equals: id } } })\n",
  // L3, L4: a use case imports Next.js and the build guard (L3) and its own data/ (L4); domain/ and
  // platform/service are near misses
  'src/modules/news/use-cases/getPost.ts':
    "import 'server-only'\nimport { draftMode } from 'next/headers'\nimport { findPost } from '../data/queries'\nimport { post } from '../domain/post'\nimport { run } from '@/platform/service/run'\n",
  // L6: data/ imports Next.js (breaks); the build guard and Payload are near misses. D3 near miss: its own posts
  'src/modules/news/data/queries.ts':
    "import 'server-only'\nimport { unstable_cache } from 'next/cache'\nimport type { Where } from 'payload'\nimport type { Post } from '@/payload-types'\nexport const findPost = (payload) => payload.find({ collection: 'posts', where: {} })\nexport const findCategories = (payload) => payload.find({ collection: 'categories' })\n",
  // L8, D3: a hook runs a Payload operation on Accounts's users (breaks); logging is a near miss
  'src/modules/news/cms/populateAuthors.ts':
    "export const populate = async ({ req }) => req.payload.findByID({ collection: 'users', id: 1 })\n",
  'src/modules/news/cms/log.ts': "export const log = ({ req }) => req.payload.logger.warn('x')\n",
  // L10: a screen imports its own data/ (breaks); its use case is a near miss
  'src/modules/news/ui/Card.tsx':
    "import { findPost } from '../data/queries'\nimport { getPost } from '../use-cases/getPost'\n",
  // L12: the composition entry exports a raw data/ read (breaks); its use case, and the same read in
  // actions.ts (record item 14, under no rule yet), are near misses
  'src/modules/news/server.ts':
    "export { findPost } from './data/queries'\nexport { getPost } from './use-cases/getPost'\n",
  'src/modules/news/actions.ts': "import { findPost } from './data/queries'\n",
  // D2, not D3: a relation field only declares a data link to the content base's categories
  'src/modules/events/cms/events.ts':
    "export const events = { slug: 'events', fields: [{ name: 'categories', type: 'relationship', relationTo: 'categories' }] }\n",
}

export const FILES = Object.keys(TEXTS).sort()
export const read = (file) => TEXTS[file] ?? ''

const reference = (from, to, field) => ({ from, to, type: 'references', count: 1, via: [field] })
const type = (slug, module, path) => ({
  id: `collection:${slug}`,
  type: 'collection',
  name: slug,
  module,
  path,
})

/**
 * The content types as `buildContentTypes` returns them. D2 breaks: posts → users (another area),
 * events and posts → categories (the content base owns them, though News's code defines them), and
 * header and footer → posts (two globals in one file). Near misses: posts → posts (same owner),
 * posts → media (no area owns it).
 */
export const CONTENT_TYPES = {
  nodes: [
    type('posts', 'module:news', 'src/modules/news/cms/posts.ts'),
    type('users', 'module:accounts', 'src/modules/accounts/cms/users.ts'),
    type('media', 'platform-area:payload', 'src/platform/payload/media.ts'),
    type('categories', 'module:news', 'src/modules/news/cms/categories.ts'),
    type('events', 'module:events', 'src/modules/events/cms/events.ts'),
    {
      ...type('header', 'module:site', 'src/modules/site/cms/navGlobal.ts'),
      id: 'global:header',
      type: 'global',
    },
    {
      ...type('footer', 'module:site', 'src/modules/site/cms/navGlobal.ts'),
      id: 'global:footer',
      type: 'global',
    },
  ],
  edges: [
    {
      from: 'collection:posts',
      to: 'collection:users',
      type: 'references',
      count: 1,
      via: ['authors (many)'],
    },
    {
      from: 'collection:posts',
      to: 'collection:posts',
      type: 'references',
      count: 1,
      via: ['relatedPosts (many)'],
    },
    {
      from: 'collection:posts',
      to: 'collection:media',
      type: 'references',
      count: 1,
      via: ['heroImage (one)'],
    },
    reference('collection:posts', 'collection:categories', 'categories (many)'),
    reference('collection:events', 'collection:categories', 'categories (many)'),
    reference('global:header', 'collection:posts', 'navItems[].link.reference (one)'),
    reference('global:footer', 'collection:posts', 'navItems[].link.reference (one)'),
  ],
}
