import { APIError, type CollectionBeforeChangeHook } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { recordingEmailSender } from '@/platform/lib/testing/recordingEmailSender'
import { anyone } from '@/platform/payload/anyone'
import { isAdmin, isAdminOrEditor } from '@/platform/payload/roles'

import { inMemoryContact } from '../testing/inMemoryContact'
import { createFormBuilderOptions } from './formBuilder'
import { limitSubmissionSize } from './limitSubmissionSize'
import { rateLimitSubmissions } from './rateLimits'

// The safeguards are only as good as their wiring: each must be registered, in this order.
const emailConfirmer = { isConfirmed: vi.fn(async () => false), request: vi.fn(async () => {}) }
const emailConfirmerFor = vi.fn(() => emailConfirmer)
const emailSender = recordingEmailSender()
const flows = inMemoryContact({
  '1': { emails: [{ emailTo: 'info@example.org' }] },
  '2': { emails: [{ emailTo: '{{email}}' }] },
  '3': { fields: [{ blockType: 'email', name: 'email' }] },
})
const flowsFor = vi.fn(() => flows)
const formBuilderOptions = createFormBuilderOptions({
  emailConfirmerFor,
  emailSenderFor: () => emailSender,
  flowsFor,
})
const submissions = formBuilderOptions.formSubmissionOverrides
const beforeChange = submissions?.hooks?.beforeChange ?? []

/** Runs a beforeChange hook for an anonymous submission with no robot-check token. */
const runAnonymous = (hook: CollectionBeforeChangeHook | undefined) =>
  hook?.({
    data: { form: 1 },
    operation: 'create',
    req: { user: null, headers: new Headers(), payload: { logger: { warn: vi.fn() } } },
  } as unknown as Parameters<CollectionBeforeChangeHook>[0])

describe('formBuilderOptions: safeguards', () => {
  it('sends every form email through guardFormEmails, with the flows of the hook’s own request', async () => {
    const email = {
      to: 'info@example.org',
      from: '',
      subject: 'Website message',
      html: '<p>Hi</p>',
      replyTo: 'ana@example.com',
    }
    const req = { context: {}, payload: { logger: { warn: vi.fn() } } }
    const beforeEmail = formBuilderOptions.beforeEmail
    const sent = await beforeEmail?.([email], {
      data: { form: 1, emailConfirmed: true },
      req,
    } as never)
    expect(sent).toEqual([email])
    expect(flowsFor).toHaveBeenCalledWith(req)
    // A setting that names the visitor's own address is refused: the guard's rules ran
    const visitorCopy = await beforeEmail?.([{ ...email, to: 'ana@example.com' }], {
      data: { form: 2 },
      req,
    } as never)
    expect(visitorCopy).toEqual([])
  })

  it('checks the size before anything else', () => {
    expect(submissions?.hooks?.beforeValidate).toEqual([limitSubmissionSize])
  })

  it('rate-limits before the robot check, so a limited client never reaches Cloudflare', () => {
    expect(beforeChange).toHaveLength(3)
    expect(beforeChange[0]).toBe(rateLimitSubmissions)
  })

  it('records the sender last, and asks them to confirm after the owner is notified', async () => {
    const data = await beforeChange[2]?.({
      data: { form: 3, submissionData: [{ field: 'email', value: 'ana@example.com' }] },
      operation: 'create',
      req: { payload: {} },
    } as unknown as Parameters<CollectionBeforeChangeHook>[0])
    expect(data).toMatchObject({ senderEmail: 'ana@example.com', emailConfirmed: false })

    const afterChange = submissions?.hooks?.afterChange ?? []
    expect(afterChange).toHaveLength(2)
    const req = { context: {} }
    await afterChange[0]?.({ data, doc: {}, operation: 'create', req } as never)
    expect(emailConfirmerFor).toHaveBeenLastCalledWith(req)
    expect(emailConfirmer.request).toHaveBeenCalledWith('ana@example.com')
  })

  it('thanks a confirmed sender through the email sender it was given (#1808)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://sprechereast.com')
    const req = { context: {}, payload: { logger: { warn: vi.fn(), error: vi.fn() } } }
    const thank = submissions?.hooks?.afterChange?.[1]
    await thank?.({
      data: { senderEmail: 'ana@example.com', emailConfirmed: true },
      doc: { id: 1 },
      operation: 'create',
      req,
    } as never)
    expect(emailSender.sent).toEqual([expect.objectContaining({ to: 'ana@example.com' })])
  })

  it('adds the sender and retention hold fields to submissions', () => {
    const fields = submissions?.fields
    const names = typeof fields === 'function' ? fields({ defaultFields: [] }) : []
    expect(names.map((f) => ('name' in f ? f.name : ''))).toEqual([
      'senderEmail',
      'emailConfirmed',
      'heldEmails',
      'retentionHold',
      'retentionHoldReason',
    ])
  })

  it('runs the robot check second: off without keys', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '')
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '')
    expect(await runAnonymous(beforeChange[1])).toEqual({ form: 1 })
  })

  it('runs the robot check second: with both keys, no token is refused with 400', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '1x0000000000000000000000000000000AA')
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '1x00000000000000000000AA')
    const error = await Promise.resolve(runAnonymous(beforeChange[1])).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(APIError)
    expect((error as APIError).status).toBe(400)
  })

  it('turns off payments', () => {
    expect(formBuilderOptions.fields).toMatchObject({ payment: false })
  })
})

describe('formBuilderOptions: access', () => {
  it('lets anyone read a form, staff change it and admins delete it', () => {
    expect(formBuilderOptions.formOverrides?.access).toEqual({
      create: isAdminOrEditor,
      read: anyone,
      update: isAdminOrEditor,
      delete: isAdmin,
    })
  })

  it('lets anyone submit, and only admins read, change or delete submissions', () => {
    const access = submissions?.access
    expect(access?.read).toBe(isAdmin)
    expect(access?.update).toBe(isAdmin)
    expect(access?.delete).toBe(isAdmin)
    expect(access?.create?.({ req: { user: null } } as Parameters<typeof isAdmin>[0])).toBe(true)
  })
})
