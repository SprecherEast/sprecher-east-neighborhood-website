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

const REQ = `type Api = { find(a: object): void; findByID(a: object): void; create(a: object): void; update(a: object): void; delete(a: object): void; db: { deleteMany(a: object): void } }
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
export type Maker = { make(id: number): () => Promise<void> }
export type Runner = { run(): Promise<void> }
export type Probes = { probe?: (address: string) => boolean }
export type Hooks = { check?: () => Promise<void>; must: () => Promise<void> }
export type Selfish = { go(): Promise<void> }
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
    'src/modules/agents/data/maker.ts',
    `import type { Req } from '@/platform/payload/store'
import type { Hooks, Maker, Runner, Selfish } from '../domain/ports'
export const payloadMaker = (req: Req): Maker => ({
  make: (id) => async () => req.payload.update({ collection: 'events', id }),
})
const deleteFlow = (req: Req) => async () => req.payload.delete({ collection: 'users' })
/** A port member bound to what a factory call returns. */
export const payloadRunner = (req: Req): Runner => ({ run: deleteFlow(req) })
/** Port members given values the source passes in, so their implementation is not found. */
export const buildHooks = (check: () => Promise<void>, must: () => Promise<void>): Hooks => ({
  check,
  must,
})
/** A store whose member reaches another one by key, so running it can run all of the store. */
export const selfishStore = (req: Req): Selfish => ({
  async go() {
    await this['other']()
  },
  other: async () => req.payload.delete({ collection: 'events' }),
})
`,
  )
  write(
    'src/modules/agents/cms/tools.ts',
    `import type { Req } from '@/platform/payload/store'
import type {
  Hooks,
  Maker,
  Probes,
  PublishFlows,
  Runner,
  Selfish,
  SubmitFlows,
  Unbound,
} from '../domain/ports'
export const submitTool = (reach: (req: Req) => SubmitFlows) => ({
  name: 'submit',
  handler: async (args: Record<string, unknown>, req: Req) => reach(req).submit(String(args.title)),
})
export const publishTool = (reach: (req: Req) => PublishFlows) => ({
  name: 'publish',
  handler: async (args: Record<string, unknown>, req: Req) => reach(req).publish(Number(args.id)),
})
/** A self-contained store made on the spot: only the method the tool calls runs. */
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
/** A factory that returns the function to run. */
const makeRun = (req: Req) => async () => req.payload.delete({ collection: 'users' })
function makeSweep(req: Req) {
  const unused = () => req.payload.create({ collection: 'posts' })
  return async () => req.payload.find({ collection: 'events' })
}
export const runLaterTool = {
  name: 'runLater',
  handler: async (args: Record<string, unknown>, req: Req) => {
    const run = makeRun(req)
    await run()
  },
}
export const runAtOnceTool = {
  name: 'runAtOnce',
  handler: async (args: Record<string, unknown>, req: Req) => (await makeSweep(req))(),
}
export const makeOnlyTool = {
  name: 'makeOnly',
  handler: async (args: Record<string, unknown>, req: Req) => {
    makeRun(req)
  },
}
/** Factories that return a function they name, or an object that holds one. */
function makeNamed(req: Req) {
  const inner = async () => req.payload.delete({ collection: 'users' })
  return inner
}
function makeDeclared(req: Req) {
  async function inner() {
    await req.payload.delete({ collection: 'posts' })
  }
  return inner
}
const makeHolder = (req: Req) => {
  const helper = async () => req.payload.create({ collection: 'users' })
  return { run: helper }
}
const makeShorthand = (req: Req) => {
  const helper = async () => req.payload.find({ collection: 'posts' })
  return { helper }
}
export const namedTool = {
  name: 'named',
  handler: async (args: Record<string, unknown>, req: Req) => {
    const run = makeNamed(req)
    await run()
  },
}
export const declaredTool = {
  name: 'declared',
  handler: async (args: Record<string, unknown>, req: Req) => makeDeclared(req)(),
}
export const holderTool = {
  name: 'holder',
  handler: async (args: Record<string, unknown>, req: Req) => makeHolder(req).run(),
}
export const shorthandTool = {
  name: 'shorthand',
  handler: async (args: Record<string, unknown>, req: Req) => makeShorthand(req).helper(),
}
export const makeTool = (reach: (req: Req) => Maker) => ({
  name: 'make',
  handler: async (args: Record<string, unknown>, req: Req) => reach(req).make(1)(),
})
export const runnerTool = (reach: (req: Req) => Runner) => ({
  name: 'runner',
  handler: async (args: Record<string, unknown>, req: Req) => reach(req).run(),
})
export const selfishTool = (reach: (req: Req) => Selfish) => ({
  name: 'selfish',
  handler: async (args: Record<string, unknown>, req: Req) => reach(req).go(),
})
export const probeTool = (probes: Probes) => ({
  name: 'probe',
  handler: async () => probes.probe?.('192.0.2.1'),
})
export const hooksTool = (hooks: Hooks) => ({
  name: 'hooks',
  handler: async () => {
    await hooks.check?.()
    await hooks.must()
  },
})
type Clearable = 'posts' | 'events' | 'users'
/** Clears every row past access, since the task acts for the server. */
async function clearRows(collection: Clearable, req: Req) {
  await req.payload.db.deleteMany({ collection })
}
export const clearTool = {
  name: 'clear',
  handler: async (args: Record<string, unknown>, req: Req) => clearRows('users', req),
}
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

  it('counts all of a store whose member reaches another one other than by a plain call', () => {
    // `go` runs `this['other']()`: the store's other members can run, so all of its code counts
    expect(rows(reach(TOOLS, 'selfish'))).toEqual([['events', ['delete (access bypassed)']]])
  })

  it('names no optional port member nothing in the source gives: the call runs nothing there', () => {
    expect(reach(TOOLS, 'probe')).toEqual([])
  })

  it('names an optional port member the source gives when its implementation is not found', () => {
    // `buildHooks` gives both members values passed in, so neither implementation is found
    const port = (name) => ({ port: name, file: 'src/modules/agents/domain/ports.ts' })
    expect(reach(TOOLS, 'hooks')).toEqual([
      { ...port('Hooks.check'), operations: [], why: [] },
      { ...port('Hooks.must'), operations: [], why: [] },
    ])
  })

  it('marks a port whose implementation is not in the source, never leaving it out unseen', () => {
    // Only a test's fake implements `Unbound.lost`: tests are not followed, so the page must say so
    expect(reach(TOOLS, 'lost')).toEqual([
      { port: 'Unbound.lost', file: 'src/modules/agents/domain/ports.ts', operations: [], why: [] },
    ])
  })
})

describe('a function a factory returns (#2016)', () => {
  it('is followed where the factory’s result is called later', () => {
    expect(rows(reach(TOOLS, 'runLater'))).toEqual([['users', ['delete (access bypassed)']]])
  })

  it('is followed where the factory’s result is called at once, with the rest of its code', () => {
    // As before ports were followed, a function written inside a followed one counts: never less
    expect(rows(reach(TOOLS, 'runAtOnce'))).toEqual([
      ['events', ['read (access bypassed)']],
      ['posts', ['create (access bypassed)']],
    ])
  })

  it('is followed when the factory is called, whether or not its result is', () => {
    expect(rows(reach(TOOLS, 'makeOnly'))).toEqual([['users', ['delete (access bypassed)']]])
  })

  it('is followed when the factory returns a `const` it names', () => {
    expect(rows(reach(TOOLS, 'named'))).toEqual([['users', ['delete (access bypassed)']]])
  })

  it('is followed when the factory returns a function it declares', () => {
    expect(rows(reach(TOOLS, 'declared'))).toEqual([['posts', ['delete (access bypassed)']]])
  })

  it('is followed when the factory returns an object holding it, by name or shorthand', () => {
    expect(rows(reach(TOOLS, 'holder'))).toEqual([['users', ['create (access bypassed)']]])
    expect(rows(reach(TOOLS, 'shorthand'))).toEqual([['posts', ['read (access bypassed)']]])
  })

  it('is followed when a port member returns it, through the member’s implementation', () => {
    expect(rows(reach(TOOLS, 'make'))).toEqual([['events', ['update (access bypassed)']]])
  })

  it('is followed when a port member is bound to what a factory call returns', () => {
    // `{ run: deleteFlow(req) }`: the implementation is a call, so the function it returns runs
    expect(rows(reach(TOOLS, 'runner'))).toEqual([['users', ['delete (access bypassed)']]])
  })
})

describe('a collection passed to a shared helper as a quoted name (#2016)', () => {
  it('is shown with what the helper does to it, and why access is bypassed', () => {
    expect(reach(TOOLS, 'clear')).toEqual([
      {
        collection: 'users',
        operations: ['delete (access bypassed)'],
        why: [
          {
            operation: 'delete',
            text: 'Clears every row past access, since the task acts for the server.',
          },
        ],
      },
    ])
  })
})
