import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { findCollectionCalls } from './collectionCalls.mjs'
import { createFixture } from './testProgram.mjs'

/*
 * Functions an area's entry file (`cms.ts`) binds to the core (#2003): the contact area binds a
 * keeper with a factory call (`keepSenders(flowsFor)`), `payload.config.ts` hands it to the
 * verification area as a value, and the verification flows call it through a parameter. The reach
 * follows a `const` holding a factory call through the factory, and a function called through a
 * parameter to the argument the source passes in, down to the adapter in `data/` that `cms.ts`
 * binds.
 */
const fixture = createFixture('reference-collection-bound-')
const { write, load, root } = fixture
let program

const REQ = `type Api = { find(a: object): void; delete(a: object): void }
export type Req = { payload: Api }
`

beforeAll(() => {
  write(
    'src/modules/contact/domain/ports.ts',
    `import type { Req } from '../data/adapter'
export type ContactFlows = { sendersWithMessages(addresses: string[]): Promise<string[]> }
export type ContactFlowsFor = (req: Req) => ContactFlows
export type Submissions = { sendersIn(addresses: string[]): Promise<string[]> }
`,
  )
  write(
    'src/modules/contact/data/adapter.ts',
    `import type { Submissions } from '../domain/ports'
${REQ}export const contactAdapter = {
  submissionsFor: (req: Req): Submissions => ({
    sendersIn: async (addresses: string[]) => {
      req.payload.find({ collection: 'form-submissions', where: { addresses } })
      return addresses
    },
  }),
}
`,
  )
  write(
    'src/modules/contact/application/contactFlows.ts',
    `import type { ContactFlows, Submissions } from '../domain/ports'
export const contactFlows = (submissions: Submissions): ContactFlows => ({
  sendersWithMessages: (addresses) => submissions.sendersIn(addresses),
})
`,
  )
  write(
    'src/modules/contact/cms/retention.ts',
    `import type { Req } from '../data/adapter'
import type { ContactFlowsFor } from '../domain/ports'
export const keepSenders =
  (flowsFor: ContactFlowsFor) =>
  (req: Req) =>
  (addresses: string[]) =>
    flowsFor(req).sendersWithMessages(addresses)
`,
  )
  write(
    'src/modules/contact/cms.ts',
    `import { contactFlows } from './application/contactFlows'
import { keepSenders as keepers } from './cms/retention'
import { contactAdapter } from './data/adapter'
import type { ContactFlowsFor } from './domain/ports'
const flowsFor: ContactFlowsFor = (req) => contactFlows(contactAdapter.submissionsFor(req))
export const keepSenders = keepers(flowsFor)
`,
  )
  write(
    'src/modules/verification/cms/retention.ts',
    `import type { Req } from '@/modules/contact/data/adapter'
export type ConfirmationFlows = { deleteExpired(): Promise<void> }
export const confirmationTask = (flowsFor: (req: Req) => ConfirmationFlows) => ({
  slug: 'expire',
  handler: async ({ req }: { req: Req }) => {
    await flowsFor(req).deleteExpired()
  },
})
`,
  )
  write(
    'src/modules/verification/cms/single.ts',
    `import type { Req } from '@/modules/contact/data/adapter'
export type SingleFlows = { deleteSingle(): Promise<void> }
export const singleTask = (flowsFor: (req: Req) => SingleFlows) => ({
  slug: 'single',
  handler: async ({ req }: { req: Req }) => {
    await flowsFor(req).deleteSingle()
  },
})
`,
  )
  write(
    'src/modules/verification/cms.ts',
    `import type { Req } from '@/modules/contact/data/adapter'
import { confirmationTask, type ConfirmationFlows } from './cms/retention'
import { singleTask, type SingleFlows } from './cms/single'
type Keeper = (addresses: string[]) => Promise<string[]>
export function createEmailVerification({ keepersFor }: { keepersFor: (req: Req) => readonly Keeper[] }) {
  const flowsFor = (req: Req): ConfirmationFlows => ({
    deleteExpired: async () => {
      req.payload.delete({ collection: 'email-confirmations' })
      for (const keeper of keepersFor(req)) await keeper(['someone'])
    },
  })
  return { retentionTask: confirmationTask(flowsFor) }
}
export function createWithOne(keeper: (req: Req) => Keeper) {
  const flowsFor = (req: Req): SingleFlows => ({ deleteSingle: async () => { await keeper(req)([]) } })
  return { retentionTask: singleTask(flowsFor) }
}
`,
  )
  write(
    'src/payload.config.ts',
    `import { keepSenders } from '@/modules/contact/cms'
import { createEmailVerification } from '@/modules/verification/cms'
export const { retentionTask } = createEmailVerification({ keepersFor: (req) => [keepSenders(req)] })
`,
  )
  write(
    'src/modules/agents/cms.ts',
    `${REQ}import { keepSenders } from '@/modules/contact/cms'
import { createWithOne } from '@/modules/verification/cms'
export const { retentionTask: byName } = createWithOne(keepSenders)
`,
  )
  write(
    'src/modules/verification/cms/unused.ts',
    `${REQ}export const never = ({ keepers }: { keepers: () => void }) => ({
  slug: 'never',
  handler: async () => { keepers() },
})
`,
  )
  program = load()
}, 60_000)

afterAll(() => fixture.cleanup())

const known = new Set(['form-submissions', 'email-confirmations'])
const reach = (entry, name) =>
  findCollectionCalls(program, root, entry, { name, knownSlugs: known }).map((c) => [
    c.collection,
    c.operations,
  ])

describe('functions bound through an entry file and handed over as values (#2003)', () => {
  it('follows a keeper made by a factory call, through the parameter that carries it, to the adapter', () => {
    expect(reach('src/modules/verification/cms/retention.ts', 'expire')).toEqual([
      ['email-confirmations', ['delete (access bypassed)']],
      ['form-submissions', ['read (access bypassed)']],
    ])
  })

  it('follows a parameter given the name of a const that holds a factory call', () => {
    // `createWithOne(keepSenders)`, where `keepSenders` is `keepers(flowsFor)` in the contact area
    expect(reach('src/modules/verification/cms/single.ts', 'single')).toEqual([
      ['form-submissions', ['read (access bypassed)']],
    ])
  })

  it('follows nothing for a parameter no call in the source gives a value', () => {
    expect(reach('src/modules/verification/cms/unused.ts', 'never')).toEqual([])
  })
})
