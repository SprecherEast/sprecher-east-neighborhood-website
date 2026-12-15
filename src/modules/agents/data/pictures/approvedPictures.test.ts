import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import type { LibraryFile } from '../../domain/libraryFile'
import { payloadApprovedPictures } from './approvedPictures'

const DOOR: LibraryFile = {
  name: 'door-creek',
  stem: 'library-door-creek-ab12cd34ef56',
  extension: '.webp',
  size: 4096,
}
const MEDIA: Record<number, { filename: string; filesize: number }> = {
  1: { filename: 'library-door-creek-ab12cd34ef56.webp', filesize: 4096 },
  2: { filename: 'library-door-creek-ab12cd34ef56.webp', filesize: 9000 },
  3: { filename: 'own-upload.webp', filesize: 4096 },
}

/** A request whose Payload finds the media above by id, and the library's files as read. */
function approvedPictures(findByID = vi.fn(async ({ id }: { id: number }) => {
  const doc = MEDIA[id]
  if (!doc) throw new Error('Not Found')
  return { id, ...doc }
})) {
  const files = vi.fn(async () => [DOOR])
  const req = { payload: { findByID } } as unknown as PayloadRequest
  return { pictures: payloadApprovedPictures(req, files), files, findByID }
}

describe('the approved pictures, as the publisher checks a cover', () => {
  it('approves a media item that shows a library file unchanged, read as the server', async () => {
    const { pictures, findByID } = approvedPictures()
    expect(await pictures.isApproved('1')).toBe(true)
    expect(findByID).toHaveBeenCalledWith(
      expect.objectContaining({ collection: 'media', id: 1, depth: 0, overrideAccess: true }),
    )
  })

  it.each([
    ['a file of another size under the library name', '2'],
    ['a file uploaded under another name', '3'],
    ['an id that names no media item', '99'],
    ['an id that is no stored id', 'not-an-id'],
  ])('refuses %s', async (_, id) => {
    expect(await approvedPictures().pictures.isApproved(id)).toBe(false)
  })

  it('reads the library once for every cover it checks', async () => {
    const { pictures, files } = approvedPictures()
    await Promise.all([pictures.isApproved('1'), pictures.isApproved('2')])
    await pictures.isApproved('3')
    expect(files).toHaveBeenCalledTimes(1)
  })

  it('reads the library again after a read that failed, and fails that check', async () => {
    const { pictures, files } = approvedPictures()
    files.mockRejectedValueOnce(new Error('library unreadable'))
    await expect(pictures.isApproved('1')).rejects.toThrow('library unreadable')
    expect(await pictures.isApproved('1')).toBe(true)
    expect(files).toHaveBeenCalledTimes(2)
  })
})
