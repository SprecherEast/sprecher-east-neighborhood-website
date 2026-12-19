import {
  generatePayloadCookie,
  type CollectionAfterOperationHook,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type CollectionBeforeOperationHook,
  type PayloadRequest,
  type SanitizedCollectionConfig,
} from 'payload'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  isAdmin,
  isAdminFieldAccess,
  isAdminOrEditorBoolean,
  isAdminOrSelf,
  serverOnlyFieldAccess,
} from '@/platform/payload/roles'

import { forgotPasswordFromSiteOnly } from './forgotPasswordFromSiteOnly'
import { noPasswordSignInForAgents } from './noPasswordSignInForAgents'
import { requireConfirmedEmailChange } from './requireConfirmedEmailChange'
import { requireCurrentPassword } from './requireCurrentPassword'
import { RESET_LINK_LIFETIME_MS } from '../domain/linkLifetimes'
import { guestOnlyFromProviders } from './guestOnlyFromProviders'
import { testAccountId, testStoredId } from '../testing/ids'
import { recordingHookFlows } from '../testing/recordingHookFlows'
import { createUsers } from './users'

const flows = recordingHookFlows()
const Users = createUsers({ flowsFor: () => flows })

describe('Users', () => {
  it('uses the shared role checks for every operation', () => {
    expect(Users.access).toEqual({
      admin: isAdminOrEditorBoolean,
      create: isAdmin,
      delete: isAdmin,
      read: isAdminOrSelf,
      unlock: isAdmin,
      update: isAdminOrSelf,
    })
  })

  it('keeps Payload’s auth defaults but the cookie’s Secure flag, the emails and verification', () => {
    // Tests don't run in production, so the flag is off here; the tests below cover both
    expect(Users.auth).toEqual({
      cookies: { secure: false },
      forgotPassword: {
        expiration: RESET_LINK_LIFETIME_MS,
        generateEmailHTML: expect.any(Function),
        generateEmailSubject: expect.any(Function),
      },
      verify: {
        generateEmailHTML: expect.any(Function),
        generateEmailSubject: expect.any(Function),
      },
    })
  })

  it('sends a branded verification email whose link opens the site’s verify page (#187)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://sprechereast.com')
    const auth = typeof Users.auth === 'object' ? Users.auth.verify : undefined
    const email = typeof auth === 'object' ? auth : undefined
    // Payload passes the request and the new user too; the email reads only the token
    const args = { token: 'abc123' } as Parameters<
      NonNullable<NonNullable<typeof email>['generateEmailHTML']>
    >[0]
    const html = await email?.generateEmailHTML?.(args)
    expect(html).toContain('href="https://sprechereast.com/verify-account?token=abc123"')
    expect(html).not.toContain('/admin')
    expect(await email?.generateEmailSubject?.(args)).toBe(
      'Confirm your email to finish your Sprecher East account',
    )
  })

  it('sends a branded reset email whose link opens the site’s reset page, not the admin', async () => {
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://sprechereast.com')
    const forgot = typeof Users.auth === 'object' ? Users.auth.forgotPassword : undefined
    const html = await forgot?.generateEmailHTML?.({ token: 'abc123' })
    expect(html).toContain('href="https://sprechereast.com/reset-password?token=abc123"')
    expect(html).not.toContain('/admin')
    expect(await forgot?.generateEmailSubject?.({ token: 'abc123' })).toBe(
      'Reset your Sprecher East password',
    )
  })

  it('lets a reset link work for the lifetime the forgot-password page tells people', () => {
    const forgot = typeof Users.auth === 'object' ? Users.auth.forgotPassword : undefined
    expect(forgot?.expiration).toBe(RESET_LINK_LIFETIME_MS)
  })

  it('asks for the current password before anyone changes their own (#233), takes forgot password from the site only (#282), sends no reset email to an unverified account (#187), and sends a note after a reset (#1353)', async () => {
    const { afterOperation, beforeChange, beforeDelete, beforeOperation, ...hooks } =
      Users.hooks ?? {}
    expect(hooks).toEqual({ beforeLogin: [noPasswordSignInForAgents] })
    // The hooks that ask the core are bound to the flows the collection is given (#1901, #1902);
    // each one's own tests prove what it does with them
    const [firstAdmin, ...changeGuards] = beforeChange ?? []
    expect(changeGuards).toEqual([
      requireCurrentPassword,
      requireConfirmedEmailChange,
      guestOnlyFromProviders,
    ])
    expect(beforeDelete).toHaveLength(1)
    const [siteOnly, noResetEmail] = beforeOperation ?? []
    expect(siteOnly).toBe(forgotPasswordFromSiteOnly)
    expect(beforeOperation).toHaveLength(2)

    const req = {} as PayloadRequest
    const isFirst = vi.spyOn(flows, 'isFirstAccount')
    const forget = vi.spyOn(flows, 'forgetPasskeysOf')
    const awaiting = vi.spyOn(flows, 'isAwaitingConfirmation')
    const data = { email: 'first@example.com' }
    expect(
      await (firstAdmin as CollectionBeforeChangeHook)({
        collection: {} as never,
        context: {},
        data,
        operation: 'create',
        req,
      }),
    ).toEqual({ ...data, role: 'admin' })
    expect(isFirst).toHaveBeenCalledOnce()
    const [deleteHook] = (beforeDelete ?? []) as CollectionBeforeDeleteHook[]
    await deleteHook?.({ collection: {} as never, context: {}, id: 7, req })
    expect(forget).toHaveBeenCalledExactlyOnceWith(testAccountId(7))
    const forgot = { data: { email: 'first@example.com' }, req }
    await (noResetEmail as CollectionBeforeOperationHook)({
      args: forgot,
      collection: {} as never,
      context: {},
      operation: 'forgotPassword',
      req,
    } as never)
    expect(awaiting).toHaveBeenCalledExactlyOnceWith('first@example.com')

    // The note after a reset, through the flows the collection is given (#1901)
    expect(afterOperation).toHaveLength(1)
    const [note] = (afterOperation ?? []) as CollectionAfterOperationHook[]
    const account = testAccountId(7)
    await note?.({
      args: {} as never,
      collection: {} as never,
      operation: 'resetPassword',
      req,
      result: { user: { id: testStoredId(account) } } as never,
    })
    expect(flows.resets).toEqual([account])
  })

  it('keeps the passkey user handle server-only and unique (#1313)', () => {
    const handle = Users.fields.find((f) => 'name' in f && f.name === 'passkeyUserHandle')
    expect(handle).toMatchObject({
      type: 'text',
      unique: true,
      index: true,
      hidden: true,
      access: serverOnlyFieldAccess,
    })
  })

  it('makes new accounts guests, and only admins may set a role', () => {
    const role = Users.fields.find((field) => 'name' in field && field.name === 'role')
    expect(role).toMatchObject({
      type: 'select',
      required: true,
      defaultValue: 'guest',
      options: [
        { label: 'Admin', value: 'admin' },
        { label: 'Editor', value: 'editor' },
        { label: 'Guest', value: 'guest' },
        { label: 'Resident', value: 'resident' },
        { label: 'Agent', value: 'agent' },
      ],
      access: { create: isAdminFieldAccess, update: isAdminFieldAccess },
    })
  })
})

/**
 * The sign-in cookie as Payload builds it from the real, sanitized config (#234): the same
 * `generatePayloadCookie` that `POST /api/users/login` and the sign-in action use.
 */
async function signInCookie(nodeEnv: string) {
  vi.stubEnv('NODE_ENV', nodeEnv)
  vi.resetModules()
  const config = await (await import('@payload-config')).default
  const users = config.collections.find(
    (collection: SanitizedCollectionConfig) => collection.slug === 'users',
  )
  if (!users?.auth) throw new Error('No users collection with auth')
  return generatePayloadCookie({
    collectionAuthConfig: users.auth,
    cookiePrefix: config.cookiePrefix,
    returnCookieAsObject: true,
    token: 'jwt',
  })
}

// Each test re-imports the whole Payload config, plugins included, which can take seconds
describe('the sign-in cookie', { timeout: 30_000 }, () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('is Secure, HttpOnly and Lax in production, so browsers send it over HTTPS only', async () => {
    expect(await signInCookie('production')).toMatchObject({
      name: 'payload-token',
      secure: true,
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
    })
  })

  it('has no Secure flag in development, so signing in over http://localhost works', async () => {
    const cookie = await signInCookie('development')
    expect(cookie.secure).toBeUndefined()
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' })
  })

  it('has no Secure flag in tests either: only a production build turns it on', async () => {
    expect((await signInCookie('test')).secure).toBeUndefined()
  })
})
