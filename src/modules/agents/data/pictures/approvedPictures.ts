import type { PayloadRequest } from 'payload'

import { toStoredId } from '@/platform/payload/storedId'

import { type LibraryFile, showsLibraryFile } from '../../domain/libraryFile'
import type { ApprovedPictures } from '../../domain/publisherPorts'

/**
 * Whether a media item shows a picture of the approved library as it is now (#1976), by the test
 * `mediaFor` finds one with (`showsLibraryFile`): the publisher puts nothing live whose cover came
 * from anywhere else. Media is read as the server; an id that names no media item is no library
 * picture, and nothing is made. The library's files (`files`: names, hashes, sizes) are read once
 * for this store, which the publisher builds once a pass; a read that failed is tried again on the
 * next check, and fails its own.
 */
export function payloadApprovedPictures(
  req: PayloadRequest,
  files: () => Promise<readonly LibraryFile[]>,
): ApprovedPictures {
  let library: Promise<readonly LibraryFile[]> | null = null
  const libraryFiles = () => {
    library ??= files().catch((error: unknown) => {
      library = null
      throw error
    })
    return library
  }
  return {
    async isApproved(media) {
      const id = toStoredId(media)
      if (id === null) return false
      const doc = await req.payload
        .findByID({ collection: 'media', id, depth: 0, overrideAccess: true })
        .catch(() => null)
      if (!doc) return false
      return (await libraryFiles()).some((file) => showsLibraryFile(file, doc))
    },
  }
}
