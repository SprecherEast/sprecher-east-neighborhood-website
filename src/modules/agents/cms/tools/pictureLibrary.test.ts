import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { readLibrary } from './pictureLibrary'
import { libraryDir } from './pictureLibraryDir'

/**
 * The approved picture library as it ships (#1671): every entry passes the manifest's rules, every
 * file it names is there, and every file there is listed, so nothing reaches the site unreviewed
 * by sitting in the folder.
 */
/** The format a file's first bytes show: JPEG, PNG or WebP. */
const formatOf = (head: Buffer) =>
  head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
    ? '.jpg'
    : head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      ? '.png'
      : head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP'
        ? '.webp'
        : 'unknown'

describe('the approved picture library', () => {
  it('lists every picture in the folder, each with its file', async () => {
    const pictures = await readLibrary()
    expect(pictures.length).toBeGreaterThan(0)
    for (const picture of pictures) {
      const file = path.join(libraryDir(), picture.file)
      // A plain file, never a link to one elsewhere, whose bytes are the format its name says
      expect(lstatSync(file).isFile(), picture.file).toBe(true)
      const head = readFileSync(file).subarray(0, 12)
      expect(formatOf(head), picture.file).toBe(path.extname(picture.file))
    }
    const files = readdirSync(libraryDir()).filter((name) => name !== 'library.json')
    expect(files.sort()).toEqual(pictures.map((picture) => picture.file).sort())
  })

  it('gives each illustration alt text with its panel’s words', async () => {
    const [holiday] = (await readLibrary()).filter((p) => p.name === 'holiday-trash-pickup')
    expect(holiday?.alt).toContain('Holiday pickup.')
    expect(holiday?.alt).toContain('Drop-offs closed.')
  })
})
