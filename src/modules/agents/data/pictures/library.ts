import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { PayloadRequest } from 'payload'

import { toItemId } from '@/platform/payload/storedId'

import { type LibraryFile, libraryFileOf, showsLibraryFile } from '../../domain/libraryFile'
import { type LibraryPicture, libraryManifest } from '../../domain/pictures'
import type { PictureLibrary } from '../../domain/ports'
import { libraryDir } from './libraryDir'

/**
 * The approved picture library (#1671): the folder `modules/agents/pictures/`, read from the
 * release on the server. A picture is in it only once a reviewed change put it there, so these
 * files are the only pictures `setPictures` and `setDraftPictures` (#2044) ever add to the site.
 * The `PictureLibrary` port's Payload side (#1935), bound through `data/adapter.ts`; the use cases
 * never read a file or make media themselves.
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

/** A library picture's bytes and its file (`libraryFileOf`): the name it is stored under, its size. */
async function readLibraryFile(picture: LibraryPicture) {
  // The manifest allows only a plain file name, so this stays inside the library folder
  const data = await readFile(/*turbopackIgnore: true*/ path.join(libraryDir(), picture.file))
  const hash = createHash('sha256').update(data).digest('hex')
  return { data, file: libraryFileOf(picture, hash, data.byteLength) }
}

/**
 * Every approved picture's file, read once (#1976): the publisher builds its approved-pictures
 * check on this, so a pass reads the manifest and hashes each file once, whatever it publishes.
 */
export async function libraryFiles(): Promise<LibraryFile[]> {
  const files: LibraryFile[] = []
  for (const picture of await readLibrary()) files.push((await readLibraryFile(picture)).file)
  return files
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
  const { data, file } = await readLibraryFile(picture)
  const { extension, stem } = file
  const { docs } = await req.payload.find({
    collection: 'media',
    where: { filename: { like: stem } },
    limit: 20,
    depth: 0,
    overrideAccess: true,
  })
  const found = docs.find((doc) => showsLibraryFile(file, doc))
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
 * The library as the core reads it (`PictureLibrary`, #2044, #1935), for `setPictures` and
 * `setDraftPictures`: the manifest read again on each call, and each picture's media item found or
 * made as the server (`mediaFor`).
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
