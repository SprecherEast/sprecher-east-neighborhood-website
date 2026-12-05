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
  // L3, L4: a use case imports Next.js (L3) and its own data/ (L4); domain/ and platform/service are near misses
  'src/modules/news/use-cases/getPost.ts':
    "import { draftMode } from 'next/headers'\nimport { findPost } from '../data/queries'\nimport { post } from '../domain/post'\nimport { run } from '@/platform/service/run'\n",
  // L6: data/ imports Next.js (breaks); the build guard and Payload are near misses. D3 near miss: its own posts
  'src/modules/news/data/queries.ts':
    "import 'server-only'\nimport { unstable_cache } from 'next/cache'\nimport type { Where } from 'payload'\nimport type { Post } from '@/payload-types'\nexport const findPost = (payload) => payload.find({ collection: 'posts', where: {} })\n",
  // L8, D3: a hook runs a Payload operation on Accounts's users (breaks); logging is a near miss
  'src/modules/news/cms/populateAuthors.ts':
    "export const populate = async ({ req }) => req.payload.findByID({ collection: 'users', id: 1 })\n",
  'src/modules/news/cms/log.ts': "export const log = ({ req }) => req.payload.logger.warn('x')\n",
  // L10: a screen imports its own data/ (breaks); its use case is a near miss
  'src/modules/news/ui/Card.tsx':
    "import { findPost } from '../data/queries'\nimport { getPost } from '../use-cases/getPost'\n",
  // L12: the composition entry exports a raw data/ read (breaks); its use case is a near miss
  'src/modules/news/server.ts':
    "export { findPost } from './data/queries'\nexport { getPost } from './use-cases/getPost'\n",
}

export const FILES = Object.keys(TEXTS).sort()
export const read = (file) => TEXTS[file] ?? ''

const type = (slug, module, path) => ({
  id: `collection:${slug}`,
  type: 'collection',
  name: slug,
  module,
  path,
})

/** The content types as `buildContentTypes` returns them. D2: posts → users breaks; posts → posts and posts → media are near misses. */
export const CONTENT_TYPES = {
  nodes: [
    type('posts', 'module:news', 'src/modules/news/cms/posts.ts'),
    type('users', 'module:accounts', 'src/modules/accounts/cms/users.ts'),
    type('media', 'platform-area:payload', 'src/platform/payload/media.ts'),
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
  ],
}
