import type { PictureLibrary } from '../domain/ports'

/**
 * An approved picture library for use-case tests (#1935): the names given, each made a media item
 * the first time it is asked for and found again after, as `data/pictures/library.ts` does with the
 * library's files. A name it doesn't list rejects, as the real one does. `made` lists each media
 * item made, in order, so a test sees a picture made once and nothing made on a refusal.
 */
export function inMemoryPictureLibrary(names: readonly string[]) {
  const media = new Map<string, number>()
  const made: string[] = []
  const library: PictureLibrary = {
    names: async () => new Set(names),
    async mediaOf(name) {
      if (!names.includes(name))
        throw new Error(`No picture named ${name} in the approved library.`)
      let stored = media.get(name)
      if (stored === undefined) {
        stored = 30 + media.size + 1
        media.set(name, stored)
        made.push(name)
      }
      return { id: String(stored), inBody: stored }
    },
  }
  return { library, made }
}
