import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { toolReach } from './reach.mjs'
import { createFixture } from './testProgram.mjs'

/*
 * A tool that reaches its collections through a port (#2016): the config file passes in a contract
 * made by a factory call, the area's entry file binds each tool to a flow on part of it, and the
 * tool's handler only calls the port. The reach follows each call on a port's type to the code
 * that implements it, and takes a factory's collection from the factory's own calls.
 */
const fixture = createFixture('reference-collection-ports-')
const { write, load, root } = fixture
let reach

const REQ = `type Api = { find(a: object): void; findByID(a: object): void; create(a: object): void; update(a: object): void; delete(a: object): void }
export type Req = { payload: Api }
`

beforeAll(() => {
  write(
    'src/platform/payload/store.ts',
    `${REQ}import { AS_SERVER } from './access'
export type Collection = 'posts' | 'events'
export type Store = {
  intake: { store(title: string): Promise<void> }
  desk: { read(id: number): Promise<void>; publish(id: number): Promise<void>; saveDraft(id: number): Promise<void> }
}

/** Reads a row past access, since the desk acts for the server. */
async function readRow(req: Req, collection: Collection, id: number) {
  req.payload.findByID({ collection, id })
}

export function payloadStore(binding: { collection: Collection }) {
  const { collection } = binding
  return (req: Req): Store => ({
    intake: {
      async store(title) {
        const common = { collection, overrideAccess: false } as const
        req.payload.create({ ...common, data: { title } })
      },
    },
    desk: {
      async read(id) {
        await readRow(req, collection, id)
      },
      async publish(id) {
        req.payload.update({ ...AS_SERVER, collection, id, data: { _status: 'published' } })
      },
      async saveDraft(id) {
        req.payload.update({ collection, id, data: { _status: 'draft' }, overrideAccess: false })
      },
    },
  })
}
`,
  )
  write('src/platform/payload/access.ts', 'export const AS_SERVER = { overrideAccess: true }\n')
  write(
    'src/modules/news/cms.ts',
    "import { payloadStore } from '@/platform/payload/store'\nexport const postStore = payloadStore({ collection: 'posts' })\n",
  )
  write(
    'src/modules/agents/domain/ports.ts',
    `export type SubmitFlows = { submit(title: string): Promise<void> }
export type PublishFlows = { publish(id: number): Promise<void> }
export type Unbound = { lost(): Promise<void> }
`,
  )
  write(
    'src/modules/agents/application/flows.ts',
    `import type { Store } from '@/platform/payload/store'
import type { PublishFlows, SubmitFlows } from '../domain/ports'
export const submitFlows = (intake: Store['intake']): SubmitFlows => ({
  submit: (title) => intake.store(title),
})
export const publishFlows = (desk: Pick<Store['desk'], 'read' | 'publish'>): PublishFlows => ({
  async publish(id) {
    await desk.read(id)
    await desk.publish(id)
  },
})
`,
  )
  write(
    'src/modules/agents/cms/tools.ts',
    `import type { Req } from '@/platform/payload/store'
import type { PublishFlows, SubmitFlows, Unbound } from '../domain/ports'
export const submitTool = (reach: (req: Req) => SubmitFlows) => ({
  name: 'submit',
  handler: async (args: Record<string, unknown>, req: Req) => reach(req).submit(String(args.title)),
})
export const publishTool = (reach: (req: Req) => PublishFlows) => ({
  name: 'publish',
  handler: async (args: Record<string, unknown>, req: Req) => reach(req).publish(Number(args.id)),
})
/** A store made on the spot: only the method the tool calls runs. */
const linkStore = (req: Req) => ({
  list: () => req.payload.find({ collection: 'users' }),
  remove: () => req.payload.delete({ collection: 'users' }),
})
export const listTool = {
  name: 'list',
  handler: async (args: Record<string, unknown>, req: Req) => {
    ;[1].forEach(() => req.payload.find({ collection: 'events' }))
    return linkStore(req).list()
  },
}
export const lostTool = (reach: (req: Req) => Unbound) => ({
  name: 'lost',
  handler: async (args: Record<string, unknown>, req: Req) => reach(req).lost(),
})
`,
  )
  write(
    'src/modules/agents/cms/tools.test.ts',
    `import type { Req } from '@/platform/payload/store'
import type { Unbound } from '../domain/ports'
export const fake = (req: Req): Unbound => ({ lost: async () => req.payload.create({ collection: 'users' }) })
`,
  )
  write(
    'src/modules/agents/cms.ts',
    `import type { Store, Req } from '@/platform/payload/store'
import { publishFlows, submitFlows } from './application/flows'
import { publishTool, submitTool } from './cms/tools'
type Stores = { posts: (req: Req) => Store }
export const createOptions = ({ stores }: { stores: Stores }) => ({
  tools: [
    submitTool((req) => submitFlows(stores.posts(req).intake)),
    publishTool((req) => publishFlows(stores.posts(req).desk)),
  ],
})
`,
  )
  write(
    'src/payload.config.ts',
    `import { createOptions } from '@/modules/agents/cms'
import { postStore } from '@/modules/news/cms'
const stores = { posts: postStore }
export const options = createOptions({ stores })
`,
  )
  const program = load()
  reach = toolReach({ program, root }, new Set(['posts', 'events', 'users']))
}, 60_000)

afterAll(() => fixture.cleanup())

const rows = (found) => found.map(({ collection, operations }) => [collection, operations])
const TOOLS = 'src/modules/agents/cms/tools.ts'

describe('a tool whose contract is a factory call passed in by the config file (#2016)', () => {
  it('follows the port call to the store the factory makes, with its own access', () => {
    expect(rows(reach(TOOLS, 'submit'))).toEqual([['posts', ['create (access checked)']]])
  })

  it('takes the collection from the factory’s call, not every value its type allows', () => {
    expect(reach(TOOLS, 'submit').map((row) => row.collection)).not.toContain('events')
  })

  it('reads the collection and access from a constant object the call spreads', () => {
    // `{ ...common, data }` names the collection and `overrideAccess: false` only through `common`
    expect(reach(TOOLS, 'submit')[0].operations).toEqual(['create (access checked)'])
  })

  it('lists only the methods its flow calls of the part it is given, never the rest', () => {
    expect(rows(reach(TOOLS, 'publish'))).toEqual([
      ['posts', ['read (access bypassed)', 'update (access bypassed)']],
    ])
    expect(reach(TOOLS, 'publish')[0].why).toEqual([
      { operation: 'read', text: 'Reads a row past access, since the desk acts for the server.' },
    ])
  })

  it('follows a function written inside another where it is called, not where it is written', () => {
    // `remove` is written in the store the tool makes but never called; the callback runs at once
    expect(rows(reach(TOOLS, 'list'))).toEqual([
      ['events', ['read (access bypassed)']],
      ['users', ['read (access bypassed)']],
    ])
  })

  it('does not follow a port into tests, so a port only a fake implements reaches nothing', () => {
    expect(reach(TOOLS, 'lost')).toEqual([])
  })
})
