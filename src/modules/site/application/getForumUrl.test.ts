import { describe, expect, it } from 'vitest'

import { inMemoryNavigationStore } from '../testing/inMemoryNavigationStore'
import { getForumUrl } from './getForumUrl'

describe('getForumUrl', () => {
  it('gives the footer’s forum address when it may be linked', async () => {
    const store = inMemoryNavigationStore({ footer: { forumAddress: 'https://forum.example.org' } })

    expect(await getForumUrl(store)).toBe('https://forum.example.org/')
  })

  it('gives no address when the footer has none, or one that is not a plain https address', async () => {
    for (const forumAddress of [null, 'http://forum.example.org', 'https://me@evil.example']) {
      expect(await getForumUrl(inMemoryNavigationStore({ footer: { forumAddress } }))).toBeNull()
    }
  })
})
