import 'server-only'

import type { Payload } from 'payload'

import { PUBLISHED } from '@/platform/payload/published'

import type { DirectoryStore } from '../domain/ports'

import { toFaqEntry, toResourceSummary } from './mappers'

/** More entries than either page will hold for a long while; both pages list everything. */
const MAX_LIST_SIZE = 200

/**
 * Lowest `order` first, then newest first, as the pages have always listed them: with `order`
 * alone, Payload adds creation time, newest first, as its own fallback. Naming it keeps that order
 * if the fallback changes, and the id, newest first, breaks a tie of two saved in the same
 * millisecond, so the order is total (#1862).
 */
const LIST_ORDER = ['order', '-createdAt', '-id']

/** The Directory storage port on Payload: published entries only, read as a visitor (#1862). */
export function payloadDirectoryStore(open: () => Promise<Payload>): DirectoryStore {
  return {
    async listFaqEntries() {
      const payload = await open()
      const result = await payload.find({
        collection: 'faq',
        // Depth 1 fills in the pages and posts an answer links to, so its links keep their address
        // (#227); only their slugs are read. A document the reader may not see stays an id, and the
        // renderer shows that link as plain text.
        depth: 1,
        populate: { pages: { slug: true }, posts: { slug: true } },
        limit: MAX_LIST_SIZE,
        sort: LIST_ORDER,
        overrideAccess: false,
        where: PUBLISHED,
        select: { question: true, answer: true, category: true },
      })
      return result.docs.map(toFaqEntry)
    },

    async listResources() {
      const payload = await open()
      const result = await payload.find({
        collection: 'resources',
        // Depth 1 loads an official's portrait (#393), with only what the card draws it from
        depth: 1,
        populate: {
          // `filename` lets Payload build `url`; `updatedAt` is the image's cache tag
          media: {
            alt: true,
            url: true,
            filename: true,
            width: true,
            height: true,
            mimeType: true,
            updatedAt: true,
          },
        },
        limit: MAX_LIST_SIZE,
        sort: LIST_ORDER,
        overrideAccess: false,
        where: PUBLISHED,
        select: {
          title: true,
          description: true,
          url: true,
          phone: true,
          category: true,
          photo: true,
          photoCredit: true,
          photoSourceUrl: true,
          links: true,
        },
      })
      return result.docs.map(toResourceSummary)
    },
  }
}
