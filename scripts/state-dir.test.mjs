import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { stateDir, writeFileAtomic } from './state-dir.mjs'

const dirs = []
const tempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'state-dir-'))
  dirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('writeFileAtomic', () => {
  it('creates the folder and writes the file', () => {
    const file = path.join(tempDir(), 'a', 'b', 'f.json')
    writeFileAtomic(file, 'x')
    expect(fs.readFileSync(file, 'utf8')).toBe('x')
  })

  it('replaces a symlink planted at the file instead of writing through it', () => {
    const dir = tempDir()
    const target = path.join(dir, 'target.txt')
    fs.writeFileSync(target, 'keep')
    const file = path.join(dir, 'f.json')
    fs.symlinkSync(target, file)
    writeFileAtomic(file, 'new')
    expect(fs.readFileSync(target, 'utf8')).toBe('keep')
    expect(fs.lstatSync(file).isSymbolicLink()).toBe(false)
    expect(fs.readFileSync(file, 'utf8')).toBe('new')
  })

  it('fails rather than write through a symlink planted at the temporary name', () => {
    const dir = tempDir()
    const target = path.join(dir, 'target.txt')
    fs.writeFileSync(target, 'keep')
    const file = path.join(dir, 'f.json')
    fs.symlinkSync(target, `${file}.${process.pid}.tmp`)
    expect(() => writeFileAtomic(file, 'new')).toThrow()
    expect(fs.readFileSync(target, 'utf8')).toBe('keep')
  })
})

describe('writeFileAtomic when the write fails', () => {
  it('removes the temporary file it created', () => {
    const dir = tempDir()
    const file = path.join(dir, 'f.json')
    const text = {
      toString: () => {
        throw new Error('no text')
      },
    }
    expect(() => writeFileAtomic(file, text)).toThrow()
    expect(fs.readdirSync(dir)).toEqual([])
  })
})

describe('stateDir', () => {
  it('is null outside a git checkout', () => {
    expect(stateDir(tempDir())).toBeNull()
  })
})
