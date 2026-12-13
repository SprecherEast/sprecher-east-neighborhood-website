import { beforeAll, describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'

import type { ContactFlows, FormEmailSettings } from '../domain/ports'

/*
 * The contract of Contact forms' flows port (decision 0026 §3.2, #1881): one suite, run against
 * every implementation, so the in-memory fake the hook tests rely on behaves as the real store
 * does. No case names the store it runs on. Runners: `testing/inMemoryContact.test.ts` (the fake)
 * and `data/forms.test.ts` (the real store). Later steps add their flows' cases here.
 */

/** A form to store: its email settings in order, and its fields (a message block has no name). */
export type SeedForm = { key: string } & FormEmailSettings

/** A store under test: `seed` replaces every form it holds with these. */
export type ContactHarness = {
  seed(forms: SeedForm[]): Promise<{ flows: ContactFlows; formIds: Record<string, ItemId> }>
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

/** Runs the contract against the store `setup` gives. */
export function describeContactContract(name: string, setup: () => Promise<ContactHarness>) {
  describe(`Contact forms' flows: ${name}`, () => {
    let flows: ContactFlows
    let formIds: Record<string, ItemId>

    beforeAll(async () => {
      ;({ flows, formIds } = await (await setup()).seed([CONTACT, QUIET]))
    }, 60_000)

    it('gives a form’s email settings in its own order, and its fields', async () => {
      const { key: _key, ...expected } = CONTACT
      expect(await flows.formEmailSettings(formIds.contact ?? '')).toEqual(expected)
    })

    it('gives a form with no email settings an empty list', async () => {
      const { key: _key, ...expected } = QUIET
      expect(await flows.formEmailSettings(formIds.quiet ?? '')).toEqual(expected)
    })

    it.each([
      ['an id no form has', '999999'],
      ['text that is no stored id', 'not-an-id'],
    ])('gives null for %s', async (_label, id) => {
      expect(await flows.formEmailSettings(id)).toBeNull()
    })
  })
}
