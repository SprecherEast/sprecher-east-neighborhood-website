import { describe, expect, it } from 'vitest'

import { fileAtRef } from './file-at-ref.mjs'

const root = process.cwd()

describe('fileAtRef', () => {
  it('reads a committed file at a ref', () => {
    expect(fileAtRef(root, 'HEAD', 'package.json').text).toContain('"name"')
  })

  it('gives no text when the ref predates the file', () => {
    expect(fileAtRef(root, 'HEAD', 'no-such-file.json')).toEqual({ text: undefined })
  })

  it('says plainly when the ref is missing or does not resolve', () => {
    expect(fileAtRef(root, undefined, 'package.json').error).toBe(
      '--against needs a git ref after it',
    )
    expect(fileAtRef(root, '--json', 'package.json').error).toBe(
      '--against needs a git ref after it',
    )
    expect(fileAtRef(root, 'no-such-ref', 'package.json').error).toContain('"no-such-ref" does not')
  })
})
