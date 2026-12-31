import { beforeEach, describe, expect, it, vi } from 'vitest'

import { POST } from './route'

const { auth, seed, getCurrentUser } = vi.hoisted(() => ({
  auth: vi.fn(),
  seed: vi.fn(),
  getCurrentUser: vi.fn(),
}))

vi.mock('payload', () => ({
  getPayload: async () => ({ auth, logger: { error: vi.fn() } }),
  createLocalReq: async () => ({}),
}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('@/endpoints/seed', () => ({ seed }))
vi.mock('@/modules/accounts/server', () => ({ getCurrentUser }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))

// Who Accounts says is signed in; its id is the core's text id (#1908)
const user = (role: string) => ({ id: '1', role })

beforeEach(() => {
  auth.mockReset()
  seed.mockReset()
  getCurrentUser.mockReset()
})

describe('POST /next/seed', () => {
  it.each([
    ['a visitor', null],
    ['a resident', user('resident')],
    ['an editor', user('editor')],
    ['an agent', user('agent')],
  ])('refuses %s without touching the data', async (_, signedIn) => {
    getCurrentUser.mockResolvedValue(signedIn)
    auth.mockResolvedValue({ user: signedIn })
    const response = await POST()
    expect(response.status).toBe(403)
    expect(auth).not.toHaveBeenCalled()
    expect(seed).not.toHaveBeenCalled()
  })

  it("decides by what Accounts says, not by Payload's own user", async () => {
    getCurrentUser.mockResolvedValue(user('resident'))
    auth.mockResolvedValue({ user: user('admin') })
    const response = await POST()
    expect(response.status).toBe(403)
    expect(seed).not.toHaveBeenCalled()
  })

  it('does not exist on the live site, even for an admin', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    getCurrentUser.mockResolvedValue(user('admin'))
    auth.mockResolvedValue({ user: user('admin') })
    const response = await POST()
    expect(response.status).toBe(404)
    expect(getCurrentUser).not.toHaveBeenCalled()
    expect(auth).not.toHaveBeenCalled()
    expect(seed).not.toHaveBeenCalled()
  })

  it('runs the seed for an admin in local development', async () => {
    getCurrentUser.mockResolvedValue(user('admin'))
    auth.mockResolvedValue({ user: user('admin') })
    const response = await POST()
    expect(response.status).toBe(200)
    expect(seed).toHaveBeenCalledTimes(1)
  })

  it('logs a failed seed and answers 500', async () => {
    getCurrentUser.mockResolvedValue(user('admin'))
    auth.mockResolvedValue({ user: user('admin') })
    seed.mockRejectedValue(new Error('boom'))
    const response = await POST()
    expect(response.status).toBe(500)
  })
})
