import { describe, expect, it } from 'vitest'

import {
  samePage as serverSamePage,
  verdictFor as serverVerdict,
} from '../src/modules/agents/domain/linkLanding.ts'
import { samePage, verdictFor } from './link-check.mjs'

// The server's link check (#2042) and this command line (#1852) give the same verdict on the same
// answer, so a link a person checked with the script is judged the same way by the publisher. The
// server adds a verdict the script has no word for: an address it refused before asking.

const SCRIPT_TO_SERVER = {
  ok: 'lands',
  redirected: 'redirected',
  broken: 'broken',
  'check by hand': 'check-by-hand',
  error: 'unreachable',
}

const PAIRS = [
  ['http://example.org/form', 'https://www.example.org/form/#top'],
  ['https://a.org/x?b=2&a=1', 'https://a.org/x?a=1&b=2'],
  ['https://a.org/apply', 'https://a.org/'],
  ['https://a.org/x', 'https://b.org/x'],
  ['https://a.org/x?id=5', 'https://a.org/x'],
  ['https://A.org/Doc', 'https://a.org/Doc'],
  ['https://a.org/Doc', 'https://a.org/doc'],
  ['https://a.org/', 'https://a.org'],
  ['https://a.org//x//', 'https://a.org/x'],
  ['https://a.org:8443/x', 'https://a.org/x'],
  ['https://www.a.org/x', 'https://a.org/x'],
  ['https://www2.a.org/x', 'https://a.org/x'],
  ['https://a.org/x?', 'https://a.org/x'],
  ['https://a.org/x?a=1&a=2', 'https://a.org/x?a=2&a=1'],
  ['https://a.org/caf%C3%A9', 'https://a.org/café'],
]

const URL_ = 'https://a.org/x'
const ANSWERS = [
  ...[100, 200, 201, 204, 299, 300, 301, 304, 400, 401, 403, 404, 410, 429, 500, 503].flatMap(
    (status) => [
      { status, finalUrl: URL_ },
      { status, finalUrl: 'https://a.org/' },
      { status, finalUrl: 'https://www.a.org/x/#top' },
    ],
  ),
  { error: 'ENOTFOUND' },
  { error: 'TimeoutError' },
]

describe('the server link check and scripts/link-check.mjs', () => {
  it('agree on which addresses name the same page', () => {
    for (const [a, b] of PAIRS) expect([a, b, serverSamePage(a, b)]).toEqual([a, b, samePage(a, b)])
  })

  it('give the same verdict on the same answer', () => {
    for (const answer of ANSWERS) {
      const script = SCRIPT_TO_SERVER[verdictFor({ url: URL_, ...answer })]
      expect([answer, serverVerdict(URL_, answer)]).toEqual([answer, script])
    }
  })
})
