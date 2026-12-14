import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'

import { confirmSender } from '../application/confirmSender'
import type { HeldEmail } from '../domain/heldEmail'
import type { FormEmailSettings, SubmissionStore } from '../domain/ports'
import { describeRetentionContract } from './retentionContract'

/*
 * The contract of Contact forms' storage port (decision 0026 §3.2, #1881, #1882, #1883): one suite,
 * run against every implementation, so the in-memory fake the hook and use-case tests rely on
 * behaves as the real store does. No case names the store it runs on. Runners:
 * `testing/inMemoryContact.test.ts` (the fake) and `data/forms.test.ts` (the real store). The
 * retention cases are in `retentionContract.ts`.
 */

/** A form to store: its email settings in order, and its fields (a message block has no name). */
export type SeedForm = { key: string } & FormEmailSettings

/**
 * A message to store, sent to the form `form` names by its key; `createdAt` (an ISO date) is when it
 * was sent, now when left out, and `retentionHold` is staff's hold, off when left out. A message
 * stored before #183 has `null` for `emailConfirmed`.
 */
export type SeedSubmission = {
  key: string
  form: string
  senderEmail: string | null
  emailConfirmed: boolean | null
  heldEmails: HeldEmail[] | null
  createdAt?: string
  retentionHold?: boolean
}

/** A store under test: `seed` replaces every form and message it holds with these. */
export type ContactHarness = {
  seed(
    forms: SeedForm[],
    submissions?: SeedSubmission[],
  ): Promise<{
    store: SubmissionStore
    formIds: Record<string, ItemId>
    submissionIds: Record<string, ItemId>
  }>
}

const CONTACT: SeedForm = {
  key: 'contact',
  emails: [
    { emailTo: 'team@example.org', cc: null, bcc: null, replyTo: '{{email}}', emailFrom: null },
    {
      emailTo: '{{email}}',
      cc: 'copy@example.org',
      bcc: null,
      replyTo: null,
      emailFrom: '{{name}}',
    },
  ],
  fields: [
    { blockType: 'text', name: 'name' },
    { blockType: 'email', name: 'email' },
    { blockType: 'message', name: null },
    { blockType: 'textarea', name: 'message' },
  ],
}

const QUIET: SeedForm = { key: 'quiet', emails: [], fields: [{ blockType: 'text', name: 'note' }] }

/** An email the form builder made, with every header a held email keeps. */
const OWNER_EMAIL: HeldEmail = {
  to: 'team@example.org',
  cc: 'board@example.org',
  bcc: 'archive@example.org',
  from: 'Sprecher East <website@example.org>',
  replyTo: 'ana@example.com',
  subject: 'Website message',
  html: '<p>Hello</p>',
}

const message = (
  key: string,
  senderEmail: string | null,
  emailConfirmed: boolean,
  heldEmails: HeldEmail[] | null = null,
): SeedSubmission => ({ key, form: 'contact', senderEmail, emailConfirmed, heldEmails })

const MESSAGES: SeedSubmission[] = [
  message('anaHeld', 'ana@example.com', false, [OWNER_EMAIL]),
  message('anaEmpty', 'ana@example.com', false),
  message('anaDone', 'ana@example.com', true, [{ ...OWNER_EMAIL, subject: 'Sent before' }]),
  message('bob', 'bob@example.com', false, [{ ...OWNER_EMAIL, replyTo: 'bob@example.com' }]),
  message('anonymous', null, false),
]

/** A sender that records each email and what Ana's messages still held as it went out. */
function watchingSender(store: SubmissionStore) {
  const sent: Array<{ email: HeldEmail; stillHeld: HeldEmail[][] }> = []
  return {
    sent,
    async send(email: HeldEmail) {
      const waiting = await store.waitingFor('ana@example.com')
      sent.push({ email, stillHeld: waiting.map(({ heldEmails }) => heldEmails) })
    },
  }
}

const sorted = (ids: ItemId[]) => [...ids].sort((a, b) => a.localeCompare(b))
const byId = <T extends { id: ItemId }>(list: T[]) =>
  [...list].sort((a, b) => a.id.localeCompare(b.id))

/** Runs the contract against the store `setup` gives. */
export function describeContactContract(name: string, setup: () => Promise<ContactHarness>) {
  describe(`Contact forms' storage port: ${name}`, () => {
    let harness: ContactHarness

    beforeAll(async () => {
      harness = await setup()
    }, 60_000)

    describe('forms', () => {
      let store: SubmissionStore
      let formIds: Record<string, ItemId>

      beforeAll(async () => {
        ;({ store, formIds } = await harness.seed([CONTACT, QUIET]))
      }, 60_000)

      it('gives a form’s email settings in its own order, and its fields', async () => {
        const { key: _key, ...expected } = CONTACT
        expect(await store.formEmailSettings(formIds.contact ?? '')).toEqual(expected)
      })

      it('gives a form with no email settings an empty list', async () => {
        const { key: _key, ...expected } = QUIET
        expect(await store.formEmailSettings(formIds.quiet ?? '')).toEqual(expected)
      })

      it('gives a form’s fields, as anyone filling it in reads them', async () => {
        expect(await store.formFields(formIds.contact ?? '')).toEqual(CONTACT.fields)
      })

      it.each([
        ['an id no form has', '999999'],
        ['text that is no stored id', 'not-an-id'],
      ])('gives null for %s', async (_label, id) => {
        expect(await store.formEmailSettings(id)).toBeNull()
        expect(await store.formFields(id)).toBeNull()
      })
    })

    describe('messages', () => {
      let store: SubmissionStore
      let ids: Record<string, ItemId>

      beforeEach(async () => {
        ;({ store, submissionIds: ids } = await harness.seed([CONTACT], MESSAGES))
      }, 60_000)

      it('finds only that sender’s messages not yet confirmed, each with the emails it holds', async () => {
        expect(byId(await store.waitingFor('ana@example.com'))).toEqual(
          byId([
            { id: ids.anaHeld ?? '', heldEmails: [OWNER_EMAIL] },
            { id: ids.anaEmpty ?? '', heldEmails: [] },
          ]),
        )
        expect(await store.waitingFor('carla@example.com')).toEqual([])
      })

      it('gives held emails back as they were stored, with their from, reply-to, cc and bcc', async () => {
        const {
          cc: _cc,
          bcc: _bcc,
          ...withoutCopies
        } = { ...OWNER_EMAIL, to: 'events@example.org' }
        await store.holdEmails(ids.anaEmpty ?? '', [OWNER_EMAIL, withoutCopies])
        const waiting = await store.waitingFor('ana@example.com')
        expect(waiting.find(({ id }) => id === ids.anaEmpty)?.heldEmails).toEqual([
          OWNER_EMAIL,
          withoutCopies,
        ])
      })

      it('clears a message’s held emails, and the message still waits for its sender', async () => {
        await store.clearHeldEmails(ids.anaHeld ?? '')
        const waiting = await store.waitingFor('ana@example.com')
        expect(waiting.find(({ id }) => id === ids.anaHeld)?.heldEmails).toEqual([])
      })

      it('marks one sender’s messages confirmed and leaves other senders alone', async () => {
        await store.markConfirmed('ana@example.com')
        expect(await store.waitingFor('ana@example.com')).toEqual([])
        expect(await store.waitingFor('bob@example.com')).toEqual([
          { id: ids.bob ?? '', heldEmails: [{ ...OWNER_EMAIL, replyTo: 'bob@example.com' }] },
        ])
      })

      it('treats a message id it never gave as naming nothing', async () => {
        await store.holdEmails('not-an-id', [OWNER_EMAIL])
        await store.clearHeldEmails('not-an-id')
        const waiting = byId(await store.waitingFor('ana@example.com'))
        expect(waiting.map(({ id }) => id)).toEqual(sorted([ids.anaHeld ?? '', ids.anaEmpty ?? '']))
        expect(waiting.find(({ id }) => id === ids.anaHeld)?.heldEmails).toEqual([OWNER_EMAIL])
      })

      it('lets a release clear each message before it sends, so a second click sends nothing', async () => {
        const sender = watchingSender(store)
        const release = () =>
          confirmSender(
            { submissions: store, sender, cap: (emails) => emails, log: { error() {} } },
            'ana@example.com',
          )
        await release()
        expect(sender.sent).toEqual([
          {
            email: { ...OWNER_EMAIL, html: '<p>Hello</p><p>Sender’s email: confirmed.</p>' },
            // By the time it went out, none of Ana's messages held it any more
            stillHeld: [[], []],
          },
        ])
        await release()
        expect(sender.sent).toHaveLength(1)
        expect(await store.waitingFor('bob@example.com')).toHaveLength(1)
      })
    })

    describeRetentionContract(() => harness)
  })
}
