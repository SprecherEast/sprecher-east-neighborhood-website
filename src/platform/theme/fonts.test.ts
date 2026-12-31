import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { siteFontCalls } from './testing/fontFaces'

const root = path.join(__dirname, '../../..')
const read = (file: string) => readFileSync(path.join(root, file), 'utf8')
const fontsDir = path.join(__dirname, 'fonts')

const source = read('src/platform/theme/fonts.ts')
const calls = siteFontCalls()
const [upright, italic, ext] = calls
const listed = calls.flatMap((call) => call.faces.map((face) => face.file))

// The site's body font is defined once (fonts.ts), from the font files kept in the repository next to it, and
// every surface reads it from there: the root layout imports those objects, and the component showcase
// serves the same files (.storybook/fonts.test.ts keeps its list equal to this one).
describe('the site font', () => {
  it('is defined in fonts.ts alone, from local files (no request to a font host)', () => {
    expect(source).toMatch(/from 'next\/font\/local'/)
    expect(source).not.toMatch(/next\/font\/google|fonts\.googleapis|fonts\.gstatic/)
    const layout = read('src/app/(frontend)/layout.tsx')
    expect(layout).toMatch(/from '@\/platform\/theme\/fonts'/)
    expect(layout).not.toMatch(/next\/font/)
  })

  it('preloads the upright latin faces alone; the rest are fetched only for a page that needs them', () => {
    // `preload` covers every file of a call, so the faces a first screen doesn't use have calls of their own
    expect(calls).toHaveLength(3)
    expect(upright).toMatchObject({ variable: '--font-poppins', preload: true, range: '' })
    expect(new Set(upright.faces.map((face) => face.style))).toEqual(new Set(['normal']))
    expect(italic).toMatchObject({ preload: false, range: '' })
    expect(new Set(italic.faces.map((face) => face.style))).toEqual(new Set(['italic']))
    expect(ext).toMatchObject({ variable: '--font-poppins-ext', preload: false })
    // Fontsource's own range for the latin-ext subset: a page without those letters never fetches it
    expect(ext.range).toMatch(/^U\+0100-02BA,/)
    expect(ext.range).toContain('U+A720-A7FF')
  })

  it('declares the italic faces in the upright call’s family, and on the page, so italic text finds them', () => {
    // Next.js names a local font's family after its export, and font-sans reads the upright call's variable
    // alone: an italic call under another name would leave the browser to slant the upright letters
    expect(upright.family).toBe(upright.name)
    expect(italic.name).not.toBe(upright.name)
    expect(italic.family).toBe(upright.family)
    expect(ext.family).not.toBe(upright.family)
    for (const layout of ['src/app/(frontend)/layout.tsx', 'developer/app/layout.tsx'])
      for (const call of calls)
        expect(read(layout), `${layout}: ${call.name}`).toContain(`${call.name}.variable`)
  })

  it('reads latin-ext BEFORE latin in font-sans, because --font-poppins carries next/font’s Arial fallback', () => {
    // next/font puts its metric-matched fallback (`local(Arial)`, no unicode-range) inside --font-poppins. With
    // latin first, a letter the latin file lacks (Ł, ő, Ş) goes to that fallback and Arial has it: on a
    // machine with Arial (iPhone, Mac, Windows) the latin-ext file is never reached. Latin-ext's own
    // unicode-range leaves out every latin letter and the space, so latin text skips straight to latin and
    // line metrics are unchanged.
    const css = read('src/app/(frontend)/globals.css')
    const sans = css.match(/--font-sans:\s*([^;]+);/)?.[1] ?? ''
    expect(
      sans
        .split(',')
        .map((part) => part.trim())
        .slice(0, 2),
    ).toEqual(['var(--font-poppins-ext)', 'var(--font-poppins)'])
  })

  it('lists every weight, upright and italic, from 300 to 700, in each subset', () => {
    const wanted = ['300', '400', '500', '600', '700'].flatMap((weight) =>
      ['normal', 'italic'].map((style) => `${weight} ${style}`),
    )
    for (const faces of [[...upright.faces, ...italic.faces], ext.faces])
      expect(faces.map((face) => `${face.weight} ${face.style}`).sort()).toEqual(wanted.sort())
  })

  it('reads a face by its keys in any order, and refuses one it cannot read', () => {
    const shuffled = `localFont({
  src: [
    { style: 'normal', path: './fonts/a.woff2', weight: '800' },
  ],
  variable: '--x',
})`
    expect(siteFontCalls(shuffled)[0].faces).toEqual([
      { file: 'a.woff2', weight: '800', style: 'normal' },
    ])
    expect(() => siteFontCalls(shuffled.replace("style: 'normal', ", ''))).toThrow(/missing a key/)
    expect(() => siteFontCalls(shuffled.replace("'./fonts/a.woff2'", '"./fonts/a.woff2"'))).toThrow(
      /missing a key/,
    )
  })

  it('has each listed file in the folder, named for its face, a real woff2, and no file nothing lists', () => {
    for (const call of calls)
      for (const { file, weight, style } of call.faces) {
        const subset = call === ext ? 'latin-ext' : 'latin'
        expect(file).toBe(`poppins-${subset}-${weight}-${style}.woff2`)
        expect(existsSync(path.join(fontsDir, file)), file).toBe(true)
        expect(readFileSync(path.join(fontsDir, file)).subarray(0, 4).toString('latin1')).toBe(
          'wOF2',
        )
      }
    expect(new Set(listed).size).toBe(20)
    expect(readdirSync(fontsDir).sort()).toEqual([...listed, 'OFL.txt'].sort())
  })

  it('keeps the font’s own licence (SIL OFL 1.1) next to the files', () => {
    const licence = read('src/platform/theme/fonts/OFL.txt')
    expect(licence).toContain('Poppins Project Authors')
    expect(licence).toContain('SIL OPEN FONT LICENSE Version 1.1')
  })

  it('is not served from an npm package any more', () => {
    expect(read('package.json')).not.toMatch(/@fontsource/)
    expect(read('package-lock.json')).not.toMatch(/@fontsource/)
  })
})
