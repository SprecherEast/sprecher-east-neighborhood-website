import type { Payload, PayloadRequest } from 'payload'

import { toItemId } from '@/platform/payload/storedId'
import { bootPayload } from '@/platform/payload/testing/inMemoryPayload'

import { type ContactHarness, describeContactContract } from '../testing/contactContract'

/** The Payload adapter against Contact forms' flows contract, on in-memory SQLite. */
async function payloadHarness(): Promise<ContactHarness> {
  const { payload }: { payload: Payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { contactAdapter } = await import('./adapter')

  return {
    async seed(forms) {
      await payload.delete({ collection: 'forms', where: { id: { exists: true } }, overrideAccess: true })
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
      // A hook's request: the flows run inside it, as they do for a submission
      const req = { payload } as PayloadRequest
      return { flows: contactAdapter.flowsFor(req), formIds }
    },
  }
}

describeContactContract('the Payload adapter', payloadHarness)
