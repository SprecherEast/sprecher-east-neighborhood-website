import { describe, expect, it, vi } from 'vitest'

// `redirect` and `notFound` throw, as in Next.js, so the render ends there
vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`)
  },
  notFound: () => {
    throw new Error('not-found')
  },
}))

import { SIGN_IN_PATH } from '../domain/paths'
import { EDITH } from '../testing/contract/fixtures'
import { testAccountId } from '../testing/ids'
import { admitToPage } from './admitToPage'

const user = { id: testAccountId(1), email: EDITH.email, name: EDITH.name, role: EDITH.role }

describe('admitToPage', () => {
  it('opens the page for the signed-in user', () => {
    expect(admitToPage({ ok: true, user })).toBe(user)
  })

  it('sends a visitor to the sign-in page', () => {
    expect(() => admitToPage({ ok: false, reason: 'signed-out' })).toThrow(
      `redirect:${SIGN_IN_PATH}`,
    )
  })

  it('shows the 404 page to anyone signed in with another role, so the page stays hidden', () => {
    expect(() => admitToPage({ ok: false, reason: 'wrong-role' })).toThrow('not-found')
  })

  it('opens the page for nothing but a yes', () => {
    const forged = { ok: 'yes', user } as unknown as Parameters<typeof admitToPage>[0]
    expect(() => admitToPage(forged)).toThrow('not-found')
  })
})
