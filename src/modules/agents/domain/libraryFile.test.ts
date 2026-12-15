import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { libraryFileOf, showsLibraryFile } from './libraryFile'

describe('a library picture’s file and the media item that shows it', () => {
  const file = libraryFileOf(
    { name: 'door-creek', file: 'door-creek.webp' },
    'ab12cd34ef56789',
    4096,
  )

  it('is stored under the picture’s name and the start of the file’s hash', () => {
    expect(file).toEqual({
      name: 'door-creek',
      stem: 'library-door-creek-ab12cd34ef56',
      extension: '.webp',
      size: 4096,
    })
  })

  it('is shown by a media item of that name and size, or the name Payload numbers again', () => {
    expect(
      showsLibraryFile(file, { filename: 'library-door-creek-ab12cd34ef56.webp', filesize: 4096 }),
    ).toBe(true)
    expect(
      showsLibraryFile(file, {
        filename: 'library-door-creek-ab12cd34ef56-2.webp',
        filesize: 4096,
      }),
    ).toBe(true)
  })

  it.each([
    ['another size', { filename: 'library-door-creek-ab12cd34ef56.webp', filesize: 4095 }],
    ['another hash', { filename: 'library-door-creek-000000000000.webp', filesize: 4096 }],
    ['another extension', { filename: 'library-door-creek-ab12cd34ef56.png', filesize: 4096 }],
    ['more after the name', { filename: 'library-door-creek-ab12cd34ef56-x.webp', filesize: 4096 }],
    ['no file name', { filename: null, filesize: 4096 }],
  ])('is not shown by a media item with %s', (_, doc) => {
    expect(showsLibraryFile(file, doc)).toBe(false)
  })
})

describe('a library file’s extension', () => {
  it.each([
    'door-creek.webp',
    'a.b.png',
    'no-extension',
    '.hidden',
    '.a.b',
    'ends-with.',
    '..',
    'a..',
    '..png',
    '...',
    '...png',
    '.png',
    'a.png',
    'a',
  ])('is the one Node’s path.extname reads from %j, as mediaFor always stored it', (name) => {
    expect(libraryFileOf({ name: 'x', file: name }, '0'.repeat(12), 1).extension).toBe(
      path.extname(name),
    )
  })
})
