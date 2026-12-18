import type { Payload } from 'payload'

import { publishedDocumentPath, publishedItemPath } from '@/platform/payload/linkedDocuments'

import type { SiteDocuments } from '../../domain/publisherPorts'

/**
 * The site itself for the publisher's link check (#1976): its public address, given at the edge,
 * the path a published page or post a link names is served at, and the path an event or post the
 * publisher put live is served at (#1977), which the Payload adapter kit reads
 * (`publishedDocumentPath`, `publishedItemPath`). A read that fails throws, so the review waits for
 * a later pass.
 */
export function payloadSiteDocuments(payload: Payload, origin: string): SiteDocuments {
  return {
    origin,
    publishedPath: (collection, id) => publishedDocumentPath(payload, collection, id),
    itemPath: (collection, id) => publishedItemPath(payload, collection, id),
  }
}
