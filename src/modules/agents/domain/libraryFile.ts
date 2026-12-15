/**
 * A picture of the approved library as a file (#1976): the name the server stores it under in
 * media, and how a media item that shows it unchanged is recognised. Pure, so the server reads
 * the library once and both `mediaFor` and the publisher's check use the same test.
 */

/** One library file: its picture's name, the media file name it is stored under, and its size. */
export type LibraryFile = { name: string; stem: string; extension: string; size: number }

/** Payload adds "-1", "-2" to a name already taken on disk, so those count as the same picture. */
const RENUMBERED = /^(?:-\d+)?$/

/**
 * A file name's extension as Node's `path.extname` reads it (pure, for the domain): from the last
 * dot, unless that dot only starts the name (`.hidden`), so `mediaFor` stores what it always did.
 */
function extensionOf(file: string): string {
  const first = file.search(/[^.]/)
  const dot = file.lastIndexOf('.')
  return first >= 0 && dot > first ? file.slice(dot) : ''
}

/**
 * The file of a library picture, from its manifest entry and the file's SHA-256 (hex) and size.
 * Its stored name carries the picture's name and the start of the hash, so a picture changed in
 * the library becomes a new media item.
 */
export function libraryFileOf(
  picture: { name: string; file: string },
  hash: string,
  size: number,
): LibraryFile {
  return {
    name: picture.name,
    stem: `library-${picture.name}-${hash.slice(0, 12)}`,
    extension: extensionOf(picture.file),
    size,
  }
}

/**
 * Whether a media item shows this file unchanged: its file name is the stored name (perhaps
 * renumbered) and its file the same size. The name alone is public, so an editor could upload a
 * file under it; the size tells that file apart.
 */
export function showsLibraryFile(
  file: LibraryFile,
  doc: { filename?: string | null; filesize?: number | null },
): boolean {
  const name = doc.filename
  if (typeof name !== 'string' || doc.filesize !== file.size) return false
  if (name.length < file.stem.length + file.extension.length) return false
  if (!name.startsWith(file.stem) || !name.endsWith(file.extension)) return false
  return RENUMBERED.test(name.slice(file.stem.length, name.length - file.extension.length))
}
