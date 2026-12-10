import { describe, expect, it, vi } from 'vitest'

import { nextBackgroundTasks } from '@/platform/service'

/**
 * The composition root binds the Next.js background tasks adapter (#1835): the provider sign-in's
 * finish, which connects Google and sends its note after the answer, gets it from `server.ts`;
 * the route passes only what the request holds.
 */

const flow = vi.hoisted(() => ({
  finishSocialSignIn: vi.fn(),
  getEnabledSocialProviders: vi.fn(),
  startSocialSignIn: vi.fn(),
}))
vi.mock('../application/socialSignIn', () => flow)
vi.mock('@payload-config', () => ({ default: {} }))

const { finishSocialSignIn } = await import('../server')

describe('server.ts', () => {
  it('finishes a provider sign-in with the Next.js background tasks', async () => {
    flow.finishSocialSignIn.mockResolvedValue('/account?social=linked')

    expect(await finishSocialSignIn('google', '?code=c&state=s', '10.0.0.1')).toBe(
      '/account?social=linked',
    )
    expect(flow.finishSocialSignIn).toHaveBeenCalledExactlyOnceWith(
      'google',
      '?code=c&state=s',
      '10.0.0.1',
      nextBackgroundTasks,
    )
  })
})
