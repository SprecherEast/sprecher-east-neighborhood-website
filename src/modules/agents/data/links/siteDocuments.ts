import type { Payload } from 'payload'

import { publishedDocumentPath } from '@/platform/payload/linkedDocuments'

import type { SiteDocuments } from '../../domain/publisherPorts'

/**
 * The site itself for the publisher's link check (#1976): its public address, given at the edge,
 * and the path a published page or post is served at, which the Payload adapter kit reads
 * (`publishedDocumentPath`). A read that fails throws, so the review waits for a later pass.
 */
export function payloadSiteDocuments(payload: Payload, origin: string): SiteDocuments {
  return {
    origin,
    publishedPath: (collection, id) => publishedDocumentPath(payload, collection, id),
  }
}
