import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`)
  }),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('next/navigation', () => ({ redirect: mocks.redirect, notFound: mocks.notFound }))

import { TYPED_ADDRESS } from '../testing/redirectFixtures'

import { PayloadRedirects } from './PayloadRedirects'

beforeEach(() => vi.clearAllMocks())

describe('PayloadRedirects', () => {
  it('sends the visitor to the redirect’s target', () => {
    expect(() => PayloadRedirects({ target: TYPED_ADDRESS })).toThrow(
      `NEXT_REDIRECT ${TYPED_ADDRESS}`,
    )
  })

  it('answers 404 when no redirect applies', () => {
    expect(() => PayloadRedirects({ target: null })).toThrow('NEXT_NOT_FOUND')
  })

  it('draws nothing on a page that exists and has no redirect', () => {
    expect(PayloadRedirects({ target: null, disableNotFound: true })).toBeNull()
    expect(mocks.notFound).not.toHaveBeenCalled()
  })

  it('still follows a redirect set over a page that exists', () => {
    expect(() => PayloadRedirects({ target: TYPED_ADDRESS, disableNotFound: true })).toThrow(
      `NEXT_REDIRECT ${TYPED_ADDRESS}`,
    )
  })
})
