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
export type Wrapped = { run(): Promise<unknown>; other(): Promise<unknown> }
export type Borrowed = { run(): Promise<unknown>; other(): Promise<unknown> }
export type Picked = { run(): Promise<unknown>; other(): Promise<unknown> }
export type Awaitable = { run(): Promise<unknown>; then(done: (value: unknown) => void): void }
export type Own = { run(): Promise<unknown>; other(): Promise<unknown> }
export type Held = { run(): Promise<unknown>; other(): Promise<unknown> }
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
import type {
  Awaitable,
  Borrowed,
  Held,
  Hooks,
  Maker,
  Own,
  Picked,
  Runner,
  Selfish,
  Wrapped,
} from '../domain/ports'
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
type Other = { other(): Promise<unknown> }
/** Hands back the function it is given, so a call through it keeps its \`this\`. */
const wrap = <F>(f: F) => f
/** Stores a call on one member could run another of: each counts whole. */
export const wrappedStore = (req: Req): Wrapped => {
  const run = wrap(function (this: Other) {
    return this.other()
  })
  return { run, other: async () => req.payload.delete({ collection: 'events' }) }
}
const shared = {
  run(this: Other) {
    return this.other()
  },
}
export const borrowedStore = (req: Req): Borrowed => ({
  run: shared.run,
  other: async () => req.payload.update({ collection: 'users' }),
})
export const pickedStore = (req: Req): Picked => ({
  run: req.payload
    ? async () => req.payload.find({ collection: 'posts' })
    : async () => req.payload.find({ collection: 'events' }),
  other: async () => req.payload.delete({ collection: 'users' }),
})
export const awaitableStore = (req: Req): Awaitable => ({
  run: async () => req.payload.find({ collection: 'posts' }),
  then(done) {
    void req.payload.delete({ collection: 'users' })
    done(undefined)
  },
})
/** Stores where no member can run another: only the member called counts, with the factory. */
export const ownStore = (req: Req): Own => {
  void req.payload.find({ collection: 'events' })
  const run = async () => req.payload.find({ collection: 'posts' })
  return { run, other: async () => req.payload.delete({ collection: 'users' }) }
}
export const heldStore = (req: Req): Held => {
  const store: Held = {
    run: async () => req.payload.find({ collection: 'posts' }),
    other: async () => req.payload.delete({ collection: 'users' }),
  }
  return store
}
`,
  )
  write(
    'src/modules/agents/cms/tools.ts',
    `import type { Req } from '@/platform/payload/store'
import type {
  Awaitable,
  Borrowed,
  Held,
  Hooks,
  Maker,
  Own,
  Picked,
  Probes,
  PublishFlows,
  Runner,
  Selfish,
  SubmitFlows,
  Unbound,
  Wrapped,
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
export const wrappedTool = (reach: (req: Req) => Wrapped) => ({
  name: 'wrapped',
  handler: async (args: Record<string, unknown>, req: Req) => reach(req).run(),
})
export const borrowedTool = (reach: (req: Req) => Borrowed) => ({
  name: 'borrowed',
  handler: async (args: Record<string, unknown>, req: Req) => reach(req).run(),
})
export const pickedTool = (reach: (req: Req) => Picked) => ({
  name: 'picked',
  handler: async (args: Record<string, unknown>, req: Req) => reach(req).run(),
})
export const awaitableTool = (reach: (req: Req) => Awaitable) => ({
  name: 'awaitable',
  handler: async (args: Record<string, unknown>, req: Req) => reach(req).run(),
})
export const ownTool = (reach: (req: Req) => Own) => ({
  name: 'own',
  handler: async (args: Record<string, unknown>, req: Req) => reach(req).run(),
})
export const heldTool = (reach: (req: Req) => Held) => ({
  name: 'held',
  handler: async (args: Record<string, unknown>, req: Req) => reach(req).run(),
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

  it('counts all of a function it calls directly, as before ports were followed', () => {
    // `remove` is written in the store the tool makes and never called: it still counts, since
    // only a call through a port narrows a store, and only one `narrowableStore` lets through
    expect(rows(reach(TOOLS, 'list'))).toEqual([
      ['events', ['read (access bypassed)']],
      ['users', ['delete (access bypassed)', 'read (access bypassed)']],
    ])
  })

  it('counts all of a store whose member reaches another one other than by a plain call', () => {
    // `go` runs `this['other']()`: the store's other members can run, so all of its code counts
    expect(rows(reach(TOOLS, 'selfish'))).toEqual([['events', ['delete (access bypassed)']]])
  })

  it.each([
    // a member that is a function a call hands back, saying `this` (typed `Other`, a type nothing
    // in the source implements, so that call is named as well)
    [
      'wrapped',
      [
        ['events', ['delete (access bypassed)']],
        [undefined, []],
      ],
    ],
    // a method borrowed from another object, saying `this`
    ['borrowed', [['users', ['update (access bypassed)']]]],
    // a member picked by a condition
    [
      'picked',
      [
        ['events', ['read (access bypassed)']],
        ['posts', ['read (access bypassed)']],
        ['users', ['delete (access bypassed)']],
      ],
    ],
    // a `then`, which awaiting the store runs
    [
      'awaitable',
      [
        ['posts', ['read (access bypassed)']],
        ['users', ['delete (access bypassed)']],
      ],
    ],
  ])('counts all of a store a member could run another one in: %s', (name, expected) => {
    expect(rows(reach(TOOLS, name))).toEqual(expected)
  })

  it('counts only the member called, with the factory’s own code, where none can run another', () => {
    // `ownStore` names a `const` arrow of its own and reads `events` as it builds the store;
    // `heldStore` returns the store through a `const` that is only returned. `other` runs in neither
    expect(rows(reach(TOOLS, 'own'))).toEqual([
      ['events', ['read (access bypassed)']],
      ['posts', ['read (access bypassed)']],
    ])
    expect(rows(reach(TOOLS, 'held'))).toEqual([['posts', ['read (access bypassed)']]])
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
