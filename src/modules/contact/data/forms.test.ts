import type { Payload, PayloadRequest } from 'payload'

import { toItemId } from '@/platform/payload/storedId'
import { bootPayload } from '@/platform/payload/testing/inMemoryPayload'

import { type ContactHarness, describeContactContract } from '../testing/contactContract'

/** The Payload adapter against Contact forms' storage contract, on in-memory SQLite. */
async function payloadHarness(): Promise<ContactHarness> {
  const { payload }: { payload: Payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { contactAdapter } = await import('./adapter')
  const everything = { id: { exists: true } }

  return {
    async seed(forms, submissions = []) {
      await payload.db.deleteMany({ collection: 'form-submissions', where: everything })
      await payload.delete({ collection: 'forms', where: everything, overrideAccess: true })
      const formIds: Record<string, string> = {}
      for (const { key, emails, fields } of forms) {
        const { id } = await payload.create({
          collection: 'forms',
          data: {
            title: key,
            confirmationType: 'redirect',
            redirect: { url: '/thanks' },
            emails: emails.map((setting) => ({ ...setting, subject: 'Website message' })),
            fields: fields.map(({ blockType, name }) =>
              blockType === 'message'
                ? { blockType: 'message' as const }
                : ({ blockType, name: name ?? '', label: name ?? '' } as never),
            ),
          },
          overrideAccess: true,
        })
        formIds[key] = toItemId(id)
      }
      const submissionIds: Record<string, string> = {}
      for (const { key, form, createdAt, retentionHold = false, ...fields } of submissions) {
        // Stored as the hooks leave a message, without running them again
        const { id } = await payload.db.create({
          collection: 'form-submissions',
          data: {
            ...fields,
            form: Number(formIds[form]),
            retentionHold,
            ...(createdAt && { createdAt, updatedAt: createdAt }),
          },
        })
        submissionIds[key] = toItemId(id as number)
      }
      // A hook's request: the store runs inside it, as it does for a submission
      const req = { payload } as PayloadRequest
      return { store: contactAdapter.submissionsFor(req), formIds, submissionIds }
    },
  }
}

describeContactContract('the Payload adapter', payloadHarness)
