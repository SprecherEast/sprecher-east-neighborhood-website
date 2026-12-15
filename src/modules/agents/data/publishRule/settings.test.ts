import type { Payload } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { payloadPublishRuleSettings } from './settings'

/*
 * The publish rule's settings on Payload (#1502, #1933): the switch and the slugs of the listed
 * categories, read past access at every call, and "off, no categories" for anything unreadable, so
 * a failed read never lets an item be published. The whole rule through real MCP calls, with the
 * global set in Admin's way, is `cms/tools/publishRule.payload.test.ts`.
 */

const payloadAnswering = (read: () => Promise<unknown>) => {
  const findGlobal = vi.fn(read)
  return { payload: { findGlobal } as unknown as Payload, findGlobal }
}

describe('payloadPublishRuleSettings', () => {
  it('reads the switch and the listed categories’ slugs past access, populated one level', async () => {
    const { payload, findGlobal } = payloadAnswering(async () => ({
      directPublishing: true,
      categories: [
        { id: 1, slug: 'trash-recycling' },
        { id: 2, slug: 'library' },
      ],
    }))
    expect(await payloadPublishRuleSettings(payload).read()).toEqual({
      switchOn: true,
      categories: ['trash-recycling', 'library'],
    })
    expect(findGlobal).toHaveBeenCalledExactlyOnceWith({
      slug: 'publish-rule-settings',
      depth: 1,
      overrideAccess: true,
    })
  })

  it('keeps only categories it could read a slug for', async () => {
    const { payload } = payloadAnswering(async () => ({
      directPublishing: true,
      categories: [3, null, { id: 4 }, { id: 5, slug: null }, { id: 6, slug: 'library' }],
    }))
    expect(await payloadPublishRuleSettings(payload).read()).toEqual({
      switchOn: true,
      categories: ['library'],
    })
  })

  it.each([
    ['the switch unset', { categories: [{ id: 1, slug: 'library' }] }],
    ['the switch anything but true', { directPublishing: 'true', categories: [] }],
  ])('is off with %s', async (_, settings) => {
    const { payload } = payloadAnswering(async () => settings)
    expect((await payloadPublishRuleSettings(payload).read()).switchOn).toBe(false)
  })

  it('lists no category when none is set', async () => {
    const { payload } = payloadAnswering(async () => ({ directPublishing: true, categories: null }))
    expect(await payloadPublishRuleSettings(payload).read()).toEqual({
      switchOn: true,
      categories: [],
    })
  })

  it('answers off, with no categories, when the settings can’t be read', async () => {
    const { payload } = payloadAnswering(async () => {
      throw new Error('database down')
    })
    expect(await payloadPublishRuleSettings(payload).read()).toEqual({
      switchOn: false,
      categories: [],
    })
  })

  it('reads again at every call, so a change applies on the next one', async () => {
    const { payload, findGlobal } = payloadAnswering(async () => ({ directPublishing: false }))
    const store = payloadPublishRuleSettings(payload)
    await store.read()
    await store.read()
    expect(findGlobal).toHaveBeenCalledTimes(2)
  })
})
