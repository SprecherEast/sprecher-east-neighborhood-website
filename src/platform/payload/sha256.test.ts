import { describe, expect, it } from 'vitest'

import { sha256Hex } from './sha256'

// Stored link-token hashes must keep matching after any change here, so the hash is pinned to
// published SHA-256 test vectors and to values worked out with another tool (`sha256sum`), not
// to this function's own output (#1868).
describe('sha256Hex, the hash a one-time link token is stored as (#1868)', () => {
  it.each([
    ['the empty text', '', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    [
      '"abc" (FIPS 180-2)',
      'abc',
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    ],
    [
      'the two-block vector (FIPS 180-2)',
      'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    ],
    [
      'a 43-character token',
      'a'.repeat(43),
      '66d34fba71f8f450f7e45598853e53bfc23bbd129027cbb131a2f4ffd7878cd0',
    ],
    [
      'an email address',
      'ana@example.com',
      '8e43ca37701228e74983efdbd0cff5c16b3b1e5d4e29a7c05626d4d25a018e11',
    ],
    [
      'text beyond ASCII, read as UTF-8',
      'café ✓',
      '3c15bbb0672ec7f843be05677dce1b0c2fb7e64a16618e498decbbdf3b6cd6e2',
    ],
  ])('gives the known hash of %s, in lowercase hex', (_name, value, expected) => {
    expect(sha256Hex(value)).toBe(expected)
  })

  it('gives the same input the same hash, and different inputs different hashes', () => {
    const token = 'k3J9_xQ-2mVb7Lr0sTzWc4YhNpE8uAo1dGfRiK6lM5n'
    expect(sha256Hex(token)).toBe(sha256Hex(token))
    expect(sha256Hex(token)).not.toBe(sha256Hex(`${token} `))
    expect(sha256Hex(token)).toMatch(/^[0-9a-f]{64}$/)
  })
})
