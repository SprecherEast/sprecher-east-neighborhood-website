import type { CollectionAfterReadHook, PayloadRequest } from 'payload'

import type { Post } from '@/payload-types'
import { toItemId } from '@/platform/payload/storedId'

import { inEditorsOrder } from '../domain/authors'
import type { AuthorNames } from '../domain/ports'

/** The authors' names for one request, which `payload.config.ts` binds to Accounts (#1880). */
export type AuthorNamesFor = (req: PayloadRequest) => AuthorNames

/**
 * Accounts are private, so a post can't show its authors by loading them as a visitor. This hook
 * asks `authorNamesFor` for their names, inside the post's own request, and copies each author's
 * id and name, in the editors' order, into `populatedAuthors`, a field hidden from the admin UI.
 * (GraphQL won't return mutated user data that differs from the schema, hence a separate field.)
 * With no author, or none found, the post is left as it is. An author whose account can't be read
 * is left out and the others keep their names; if the ask fails as a whole, that is logged and the
 * post has no names rather than failing its read.
 */
export const createPopulateAuthors =
  (authorNamesFor: AuthorNamesFor): CollectionAfterReadHook<Post> =>
  async ({ doc, req }) => {
    if (!doc?.authors || doc.authors.length === 0) return doc

    const ids = doc.authors.map((author) =>
      toItemId(typeof author === 'object' ? author.id : author),
    )
    try {
      const authors = inEditorsOrder(ids, await authorNamesFor(req).namesOf(ids))
      if (authors.length > 0) doc.populatedAuthors = authors
    } catch (error) {
      req.payload.logger.error({ err: error, msg: `Could not read the authors of post ${doc.id}` })
    }
    return doc
  }
