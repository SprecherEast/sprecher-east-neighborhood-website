import { existsSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { readLibrary } from './pictureLibrary'
import { libraryDir } from './pictureLibraryDir'

/**
 * The approved picture library as it ships (#1671): every entry passes the manifest's rules, every
 * file it names is there, and every file there is listed, so nothing reaches the site unreviewed
 * by sitting in the folder.
 */
describe('the approved picture library', () => {
  it('lists every picture in the folder, each with its file', async () => {
    const pictures = await readLibrary()
    expect(pictures.length).toBeGreaterThan(0)
    for (const picture of pictures) {
      const file = path.join(libraryDir(), picture.file)
      expect(existsSync(file), picture.file).toBe(true)
      expect(statSync(file).size).toBeGreaterThan(0)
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
