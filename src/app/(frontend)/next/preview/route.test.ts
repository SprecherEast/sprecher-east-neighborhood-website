import type { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { GET } from './route'

const { getCurrentUser, logServerFailure, draft, redirect } = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  logServerFailure: vi.fn(),
  draft: { enable: vi.fn(), disable: vi.fn() },
  redirect: vi.fn(),
}))

vi.mock('@/modules/accounts/server', () => ({ getCurrentUser }))
vi.mock('@/platform/service', () => ({ logServerFailure }))
vi.mock('next/headers', () => ({ draftMode: async () => draft }))
vi.mock('next/navigation', () => ({ redirect }))

const SECRET = 's3cret'
const PAGE = '/posts/hello'
const PARAMS = { path: PAGE, collection: 'posts', slug: 'hello', previewSecret: SECRET }

/** Who Accounts says is signed in, as its `CurrentUser`, whose id is text (#1908). */
const user = (role: string) => ({ id: '1', email: 'someone@example.com', name: null, role })

const previewRequest = (params: Partial<Record<keyof typeof PARAMS, string | null>> = {}) => {
  const url = new URL('https://sprechereast.example/next/preview')
  for (const [name, value] of Object.entries({ ...PARAMS, ...params })) {
    if (value !== null) url.searchParams.set(name, value)
  }
  return new Request(url) as unknown as NextRequest
}

const REFUSED = 'You are not allowed to preview this page'

beforeEach(() => {
  vi.stubEnv('PREVIEW_SECRET', SECRET)
  for (const fn of [getCurrentUser, logServerFailure, draft.enable, draft.disable, redirect]) {
    fn.mockReset()
  }
})

describe('GET /next/preview', () => {
  it.each([
    ['a visitor', null],
    ['a resident', user('resident')],
    ['a guest', user('guest')],
    ['an agent account', user('agent')],
  ])('refuses %s and keeps draft mode off', async (_, signedIn) => {
    getCurrentUser.mockResolvedValue(signedIn)
    const response = await GET(previewRequest())
    expect(response.status).toBe(403)
    expect(await response.text()).toBe(REFUSED)
    expect(draft.disable).toHaveBeenCalled()
    expect(draft.enable).not.toHaveBeenCalled()
    expect(redirect).not.toHaveBeenCalled()
  })

  it.each([
    ['an editor', user('editor')],
    ['an admin', user('admin')],
  ])('turns on draft mode for %s and opens the same page', async (_, signedIn) => {
    getCurrentUser.mockResolvedValue(signedIn)
    await GET(previewRequest())
    expect(draft.enable).toHaveBeenCalled()
    expect(draft.disable).not.toHaveBeenCalled()
    expect(redirect).toHaveBeenCalledWith(PAGE)
  })

  it.each([
    ['a wrong', 'other'],
    ['a missing', null],
  ])('refuses %s preview secret before checking who is signed in', async (_, previewSecret) => {
    const response = await GET(previewRequest({ previewSecret }))
    expect(response.status).toBe(403)
    expect(getCurrentUser).not.toHaveBeenCalled()
    expect(draft.enable).not.toHaveBeenCalled()
  })

  it.each(['path', 'collection', 'slug'] as const)(
    'answers 404 without a %s, before checking who is signed in',
    async (name) => {
      const response = await GET(previewRequest({ [name]: null }))
      expect(response.status).toBe(404)
      expect(getCurrentUser).not.toHaveBeenCalled()
      expect(draft.enable).not.toHaveBeenCalled()
    },
  )

  it('answers 500 for a path that is not on this site, before checking who is signed in', async () => {
    const response = await GET(previewRequest({ path: 'https://elsewhere.example/' }))
    expect(response.status).toBe(500)
    expect(getCurrentUser).not.toHaveBeenCalled()
    expect(draft.enable).not.toHaveBeenCalled()
  })

  it('logs a failure to find who is signed in and refuses, leaving draft mode alone', async () => {
    const failure = new Error('database down')
    getCurrentUser.mockRejectedValue(failure)
    const response = await GET(previewRequest())
    expect(response.status).toBe(403)
    expect(await response.text()).toBe(REFUSED)
    expect(logServerFailure).toHaveBeenCalledWith(expect.any(String), failure)
    expect(draft.enable).not.toHaveBeenCalled()
    expect(redirect).not.toHaveBeenCalled()
  })
})
