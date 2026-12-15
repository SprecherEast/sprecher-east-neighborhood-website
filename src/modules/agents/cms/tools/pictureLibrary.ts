import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { PayloadRequest } from 'payload'

import { toItemId, toStoredId } from '@/platform/payload/storedId'

import { type LibraryPicture, libraryManifest } from '../../domain/pictures'
import type { PictureLibrary } from '../../domain/draftPicturePorts'
import type { ApprovedPictures } from '../../domain/publisherPorts'
import { libraryDir } from './pictureLibraryDir'

/**
 * The approved picture library (#1671): the folder `modules/agents/pictures/`, read from the
 * release on the server. A picture is in it only once a reviewed change put it there, so these
 * files are the only pictures `setPictures` and `setDraftPictures` (#2044) ever add to the site.
 */

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
}

/** Every approved picture, checked against the manifest's rules on each read. */
export async function readLibrary(): Promise<LibraryPicture[]> {
  const file = path.join(libraryDir(), 'library.json')
  const raw: unknown = JSON.parse(await readFile(/*turbopackIgnore: true*/ file, 'utf8'))
  return libraryManifest.parse(raw).pictures
}

/** A library picture's file, and how a media item that shows it unchanged is recognised. */
async function libraryFileOf(picture: LibraryPicture) {
  // The manifest allows only a plain file name, so this stays inside the library folder
  const data = await readFile(/*turbopackIgnore: true*/ path.join(libraryDir(), picture.file))
  const extension = path.extname(picture.file)
  const hash = createHash('sha256').update(data).digest('hex').slice(0, 12)
  const stem = `library-${picture.name}-${hash}`
  // Payload adds "-1", "-2" to a name already taken on disk, so those count as the same picture
  const same = new RegExp(`^${stem}(?:-\\d+)?\\${extension}$`)
  const shows = (doc: { filename?: string | null; filesize?: number | null }) =>
    typeof doc.filename === 'string' && same.test(doc.filename) && doc.filesize === data.byteLength
  return { data, extension, stem, shows }
}

/**
 * The media item that shows this picture, made from the library file the first time it is used
 * and found again after. Its file name carries the picture's name and the start of the file's
 * hash, so a picture changed in the library becomes a new media item. A media item counts as the
 * picture only when its file is also the same size; the name alone is public, so an editor could
 * upload or replace a file under it, and then the server makes a fresh item. Written as the
 * server: agents can't create media themselves.
 */
export async function mediaFor(req: PayloadRequest, picture: LibraryPicture) {
  const { data, extension, stem, shows } = await libraryFileOf(picture)
  const { docs } = await req.payload.find({
    collection: 'media',
    where: { filename: { like: stem } },
    limit: 20,
    depth: 0,
    overrideAccess: true,
  })
  const found = docs.find(shows)
  if (found) return found.id
  const created = await req.payload.create({
    collection: 'media',
    data: {
      alt: picture.alt,
      credit: picture.credit,
      license: picture.license as never,
      licenseUrl: picture.licenseUrl,
      sourceUrl: picture.sourceUrl,
    },
    file: {
      data,
      mimetype: MIME_TYPES[extension] ?? 'application/octet-stream',
      name: `${stem}${extension}`,
      size: data.byteLength,
    },
    overrideAccess: true,
  })
  req.payload.logger.info(`Library picture added to media: ${picture.name} as ${created.id}`)
  return created.id
}

/**
 * The library as the core reads it (`PictureLibrary`, #2044), for `setDraftPictures`: the manifest
 * read again on each call, and each picture's media item found or made as the server (`mediaFor`).
 */
export const payloadPictureLibrary = (req: PayloadRequest): PictureLibrary => ({
  names: async () => new Set((await readLibrary()).map((picture) => picture.name)),
  async mediaOf(name) {
    const picture = (await readLibrary()).find((each) => each.name === name)
    if (!picture) throw new Error(`No picture named ${name} in the approved library.`)
    const id = await mediaFor(req, picture)
    return { id: toItemId(id), inBody: id }
  },
})

/**
 * Whether a media item shows a picture of the approved library as it is now, by the same test
 * `mediaFor` finds one with (#1976): the publisher puts nothing live whose cover came from anywhere
 * else. Read as the server; an id that names no media item is no library picture. It makes nothing.
 */
export const payloadApprovedPictures = (req: PayloadRequest): ApprovedPictures => ({
  async isApproved(media) {
    const id = toStoredId(media)
    if (id === null) return false
    const doc = await req.payload
      .findByID({ collection: 'media', id, depth: 0, overrideAccess: true })
      .catch(() => null)
    if (!doc) return false
    for (const picture of await readLibrary()) {
      if ((await libraryFileOf(picture)).shows(doc)) return true
    }
    return false
  },
})
