import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { toolReach } from './reach.mjs'
import { createFixture } from './testProgram.mjs'

/*
 * Parity with the finder before ports were followed (#2016): it walked all of a followed function's
 * code, every function written inside it included, so each shape below was found there. Following
 * ports must keep finding at least that, and does: a followed function counts all its code, as it
 * did. `MAIN` is what that finder found on this fixture (run on `origin/main` 2632128e), one tool
 * per shape: the shapes its own tests cover, the ones reading its code shows, and the ones reviews
 * of this change found lost while it also narrowed a store to the methods its caller called
 * (since removed). The `passed…` tools hand a store to a function that uses it some other way than
 * calling its methods directly (passes it to code outside the source, copies a method into a
 * `const`, looks one up by key, binds one, or calls it through a type the store is not declared
 * as). From the fifth review: a factory's argument used in the one method called (`boundAtOnce`,
 * `boundHeld`), a store whose method reaches another through the `const` it is returned by,
 * `this[…]` or a returned `this` (`aliased`, `thisKey`, `self`), and a store held by a `var` used
 * outside its block (`var`). From the sixth: a member that is a function a call hands back
 * (`wrapped`), one picked by a condition (`picked`), a method borrowed from another object
 * (`borrowed`), each saying `this`; a store whose `then` runs when it is awaited (`awaited`); and a
 * factory that writes another `const` of the returned name inside a nested function (`decoy`).
 */
const fixture = createFixture('reference-collection-parity-')
const { write, load, root } = fixture
let reach

const REQ = `type Api = { find(a: object): void; findByID(a: object): void; create(a: object): void; update(a: object): void; delete(a: object): void; db: { deleteMany(a: object): void } }
export type Req = { payload: Api }
`

beforeAll(() => {
  write(
    'src/modules/parity/helpers.ts',
    `${REQ}export const MEDIA = 'media'
/** Runs a step again once if it fails. */
export async function withRetry<T>(fn: () => Promise<T>) {
  try {
    return await fn()
  } catch {
    return fn()
  }
}
export function readPosts(req: Req) {
  req.payload.find({ collection: 'posts' })
}
/** Counts a collection's rows past access, since the count is for the server. */
export function countRows(req: Req, collection: string) {
  req.payload.find({ collection, overrideAccess: true })
}
export const makeRun = (req: Req) => async () => req.payload.delete({ collection: 'users' })
export function makeNamed(req: Req) {
  const inner = async () => req.payload.delete({ collection: 'events' })
  return inner
}
export function makeDeclared(req: Req) {
  async function inner() {
    await req.payload.delete({ collection: 'pages' })
  }
  return inner
}
export const makeHolder = (req: Req) => {
  const helper = async () => req.payload.create({ collection: 'users' })
  return { run: helper }
}
export const makeShorthand = (req: Req) => {
  const helper = async () => req.payload.find({ collection: 'forms' })
  return { helper }
}
export const viaCall = (req: Req) => ({ run: makeRun(req) })
export const viaConst = (req: Req) => {
  const run = makeRun(req)
  return { run }
}
export const makeStore = (req: Req) => ({
  remove: async (id: number) => req.payload.delete({ collection: 'media', id }),
  update: async (id: number) => req.payload.update({ collection: 'pages', id }),
})
export function pick(req: Req, early: boolean) {
  return early
    ? async () => req.payload.create({ collection: 'events' })
    : async () => req.payload.update({ collection: 'events' })
}
export const steps = (req: Req) => [async () => req.payload.create({ collection: 'forms' })]
export const handedStore = (req: Req) => ({
  run: async () => req.payload.delete({ collection: 'users' }),
  other: async () => req.payload.update({ collection: 'forms' }),
})
export const grabbedStore = (req: Req) => ({
  run: async () => req.payload.create({ collection: 'media' }),
  other: async () => req.payload.delete({ collection: 'posts' }),
})
export const keyedStore = (req: Req) => ({
  run: async () => req.payload.update({ collection: 'pages' }),
  other: async () => req.payload.create({ collection: 'events' }),
})
export const boundStore = (req: Req) => ({
  run: async () => req.payload.find({ collection: 'posts' }),
  other: async () => req.payload.delete({ collection: 'forms' }),
})
export const runnerStore = (req: Req) => ({
  run: async () => req.payload.delete({ collection: 'forms' }),
  other: async () => req.payload.update({ collection: 'users' }),
})
export const POSTS = 'posts'
export const makeBound = (req: Req, collection: string) => ({
  run: async () => req.payload.delete({ collection }),
  other: async () => undefined,
})
export const aliasStore = (req: Req) => {
  const obj = {
    run: async () => {
      const f = obj.other
      await f()
    },
    other: async () => req.payload.update({ collection: 'pages' }),
  }
  return obj
}
export const keyStore = (req: Req) => ({
  async run() {
    await this['other']()
  },
  async other() {
    await req.payload.delete({ collection: 'events' })
  },
})
export const selfStore = (req: Req) => ({
  self() {
    return this
  },
  other: async () => req.payload.update({ collection: 'users' }),
})
export const varStore = (req: Req) => ({
  run: async () => req.payload.find({ collection: 'forms' }),
  other: async () => req.payload.delete({ collection: 'users' }),
})
type Other = { other(): Promise<unknown> }
/** Hands back the function it is given, so a call through it keeps its \`this\`. */
const wrap = <F>(f: F) => f
export const wrapStore = (req: Req) => {
  const run = wrap(function (this: Other) {
    return this.other()
  })
  return { run, other: async () => req.payload.update({ collection: 'forms' }) }
}
const noop = async () => undefined
export const pickedStore = (req: Req, flag: boolean) => {
  const run = flag
    ? function (this: Other) {
        return this.other()
      }
    : noop
  return { run, other: async () => req.payload.create({ collection: 'pages' }) }
}
const shared = {
  run(this: Other) {
    return this.other()
  },
}
export const borrowStore = (req: Req) => ({
  run: shared.run,
  other: async () => req.payload.delete({ collection: 'users' }),
})
export const runner = (req: Req) => ({ run: async () => req.payload.find({ collection: 'posts' }) })
export const thenStore = (req: Req) => ({
  then(resolve: (s: ReturnType<typeof runner>) => void) {
    void req.payload.update({ collection: 'events' })
    resolve(runner(req))
  },
})
const api = { run: async () => undefined }
export function decoyStore(req: Req) {
  const extra = (() => {
    const api = {
      run: async () => undefined,
      other: async () => req.payload.delete({ collection: 'media' }),
    }
    return api
  })()
  void Promise.resolve(extra).then((e) => e['other']())
  return api
}
`,
  )
  write('vendor/outside.ts', 'export const hand = (value: unknown) => value\n')
  write(
    'src/modules/parity/passOn.ts',
    `import { hand } from '../../../vendor/outside'
import type { boundStore, grabbedStore, handedStore, keyedStore } from './helpers'
export type Runner = { run(): Promise<unknown> }
export const handOut = (s: ReturnType<typeof handedStore>) => hand(s)
export async function grab(s: ReturnType<typeof grabbedStore>) {
  const f = s.run
  await f()
}
export async function keyed(s: ReturnType<typeof keyedStore>, k: 'run') {
  await s[k]()
}
export async function bound(s: ReturnType<typeof boundStore>) {
  await s.run.bind(s)()
}
export const asRunner = (s: Runner) => () => s.run()
`,
  )
  write(
    'src/modules/parity/tools.ts',
    `import type { Req } from './helpers'
import { hand } from '../../../vendor/outside'
import { asRunner, bound, grab, handOut, keyed } from './passOn'
import {
  MEDIA,
  POSTS,
  aliasStore,
  borrowStore,
  boundStore,
  countRows,
  decoyStore,
  grabbedStore,
  handedStore,
  keyStore,
  keyedStore,
  makeBound,
  makeDeclared,
  makeHolder,
  makeNamed,
  makeRun,
  makeShorthand,
  makeStore,
  pick,
  pickedStore,
  readPosts,
  runnerStore,
  selfStore,
  steps,
  thenStore,
  varStore,
  viaCall,
  viaConst,
  withRetry,
  wrapStore,
} from './helpers'
type Args = Record<string, unknown>
export const directTool = {
  name: 'direct',
  handler: async (args: Args, req: Req) => req.payload.find({ collection: 'posts', overrideAccess: false }),
}
export const helperTool = { name: 'helper', handler: async (args: Args, req: Req) => readPosts(req) }
export const constantTool = {
  name: 'constant',
  handler: async (args: Args, req: Req) => countRows(req, MEDIA),
}
export const literalCallbackTool = {
  name: 'literalCallback',
  handler: async (args: Args, req: Req) => withRetry(async () => req.payload.find({ collection: 'events' })),
}
export const namedCallbackTool = {
  name: 'namedCallback',
  handler: async (args: Args, req: Req) => {
    const cb = async () => req.payload.delete({ collection: 'users' })
    await withRetry(cb)
  },
}
export const mapCallbackTool = {
  name: 'mapCallback',
  handler: async (args: Args, req: Req) => {
    const cb = async (id: number) => req.payload.delete({ collection: 'posts', id })
    await Promise.all([1, 2].map(cb))
  },
}
export const laterTool = {
  name: 'later',
  handler: async (args: Args, req: Req) => {
    const run = async () => req.payload.update({ collection: 'forms' })
    await run()
  },
}
export const declaredInsideTool = {
  name: 'declaredInside',
  handler: async (args: Args, req: Req) => {
    async function inner() {
      await req.payload.create({ collection: 'media' })
    }
    await inner()
  },
}
export const objectInsideTool = {
  name: 'objectInside',
  handler: async (args: Args, req: Req) => {
    const ops = { go: async () => req.payload.delete({ collection: 'forms' }) }
    await ops.go()
  },
}
export const atOnceTool = {
  name: 'atOnce',
  handler: async (args: Args, req: Req) => makeRun(req)(),
}
export const heldResultTool = {
  name: 'heldResult',
  handler: async (args: Args, req: Req) => {
    const run = makeRun(req)
    await run()
  },
}
export const namedReturnTool = {
  name: 'namedReturn',
  handler: async (args: Args, req: Req) => makeNamed(req)(),
}
export const declaredReturnTool = {
  name: 'declaredReturn',
  handler: async (args: Args, req: Req) => makeDeclared(req)(),
}
export const holderTool = { name: 'holder', handler: async (args: Args, req: Req) => makeHolder(req).run() }
export const shorthandTool = {
  name: 'shorthand',
  handler: async (args: Args, req: Req) => makeShorthand(req).helper(),
}
export const factoryPropertyTool = {
  name: 'factoryProperty',
  handler: async (args: Args, req: Req) => viaCall(req).run(),
}
export const factoryPropertyHeldTool = {
  name: 'factoryPropertyHeld',
  handler: async (args: Args, req: Req) => {
    const r = viaCall(req)
    await r.run()
  },
}
export const factoryConstTool = {
  name: 'factoryConst',
  handler: async (args: Args, req: Req) => viaConst(req).run(),
}
export const destructuredTool = {
  name: 'destructured',
  handler: async (args: Args, req: Req) => {
    const { run } = viaCall(req)
    await run()
  },
}
export const byReferenceTool = {
  name: 'byReference',
  handler: async (args: Args, req: Req) => {
    const store = makeStore(req)
    await Promise.all([1, 2].map(store.remove))
  },
}
export const elementTool = {
  name: 'element',
  handler: async (args: Args, req: Req) => makeStore(req)['update'](1),
}
export const conditionTool = {
  name: 'condition',
  handler: async (args: Args, req: Req) => pick(req, Boolean(args.early))(),
}
export const listTool = {
  name: 'list',
  handler: async (args: Args, req: Req) => {
    for (const step of steps(req)) await step()
  },
}
export const passedOutsideTool = {
  name: 'passedOutside',
  handler: async (args: Args, req: Req) => handOut(handedStore(req)),
}
export const passedGrabbedTool = {
  name: 'passedGrabbed',
  handler: async (args: Args, req: Req) => grab(grabbedStore(req)),
}
export const passedKeyedTool = {
  name: 'passedKeyed',
  handler: async (args: Args, req: Req) => keyed(keyedStore(req), 'run'),
}
export const passedBoundTool = {
  name: 'passedBound',
  handler: async (args: Args, req: Req) => bound(boundStore(req)),
}
export const passedAsPortTool = {
  name: 'passedAsPort',
  handler: async (args: Args, req: Req) => asRunner(runnerStore(req))(),
}
export const boundAtOnceTool = {
  name: 'boundAtOnce',
  handler: async (args: Args, req: Req) => makeBound(req, POSTS).run(),
}
export const boundHeldTool = {
  name: 'boundHeld',
  handler: async (args: Args, req: Req) => {
    const s = makeBound(req, POSTS)
    await s.run()
  },
}
export const aliasedTool = {
  name: 'aliased',
  handler: async (args: Args, req: Req) => aliasStore(req).run(),
}
export const thisKeyTool = {
  name: 'thisKey',
  handler: async (args: Args, req: Req) => keyStore(req).run(),
}
export const selfTool = {
  name: 'self',
  handler: async (args: Args, req: Req) => hand(selfStore(req).self()),
}
export const varTool = {
  name: 'var',
  handler: async (args: Args, req: Req) => {
    if (args.early) {
      var s = varStore(req)
      await s.run()
    }
    hand(s)
  },
}
export const wrappedTool = {
  name: 'wrapped',
  handler: async (args: Args, req: Req) => wrapStore(req).run(),
}
export const pickedTool = {
  name: 'picked',
  handler: async (args: Args, req: Req) => pickedStore(req, Boolean(args.early)).run(),
}
export const borrowedTool = {
  name: 'borrowed',
  handler: async (args: Args, req: Req) => borrowStore(req).run(),
}
export const awaitedTool = {
  name: 'awaited',
  handler: async (args: Args, req: Req) => (await thenStore(req)).run(),
}
export const decoyTool = {
  name: 'decoy',
  handler: async (args: Args, req: Req) => decoyStore(req).run(),
}
`,
  )
  reach = toolReach(
    { program: load(), root },
    new Set(['posts', 'events', 'users', 'media', 'pages', 'forms']),
  )
}, 60_000)

afterAll(() => fixture.cleanup())

const TOOLS = 'src/modules/parity/tools.ts'

/** What the finder found on `origin/main` for each tool: `[collection, operations]` rows. */
const MAIN = {
  direct: [['posts', ['read (access checked)']]],
  helper: [['posts', ['read (access bypassed)']]],
  constant: [['media', ['read (access bypassed)']]],
  literalCallback: [['events', ['read (access bypassed)']]],
  namedCallback: [['users', ['delete (access bypassed)']]],
  mapCallback: [['posts', ['delete (access bypassed)']]],
  later: [['forms', ['update (access bypassed)']]],
  declaredInside: [['media', ['create (access bypassed)']]],
  objectInside: [['forms', ['delete (access bypassed)']]],
  atOnce: [['users', ['delete (access bypassed)']]],
  heldResult: [['users', ['delete (access bypassed)']]],
  namedReturn: [['events', ['delete (access bypassed)']]],
  declaredReturn: [['pages', ['delete (access bypassed)']]],
  holder: [['users', ['create (access bypassed)']]],
  shorthand: [['forms', ['read (access bypassed)']]],
  factoryProperty: [['users', ['delete (access bypassed)']]],
  factoryPropertyHeld: [['users', ['delete (access bypassed)']]],
  factoryConst: [['users', ['delete (access bypassed)']]],
  destructured: [['users', ['delete (access bypassed)']]],
  byReference: [
    ['media', ['delete (access bypassed)']],
    ['pages', ['update (access bypassed)']],
  ],
  element: [
    ['media', ['delete (access bypassed)']],
    ['pages', ['update (access bypassed)']],
  ],
  condition: [['events', ['create (access bypassed)', 'update (access bypassed)']]],
  list: [['forms', ['create (access bypassed)']]],
  passedOutside: [
    ['forms', ['update (access bypassed)']],
    ['users', ['delete (access bypassed)']],
  ],
  passedGrabbed: [
    ['media', ['create (access bypassed)']],
    ['posts', ['delete (access bypassed)']],
  ],
  passedKeyed: [
    ['events', ['create (access bypassed)']],
    ['pages', ['update (access bypassed)']],
  ],
  passedBound: [
    ['forms', ['delete (access bypassed)']],
    ['posts', ['read (access bypassed)']],
  ],
  passedAsPort: [
    ['forms', ['delete (access bypassed)']],
    ['users', ['update (access bypassed)']],
  ],
  boundAtOnce: [['posts', ['delete (access bypassed)']]],
  boundHeld: [['posts', ['delete (access bypassed)']]],
  aliased: [['pages', ['update (access bypassed)']]],
  thisKey: [['events', ['delete (access bypassed)']]],
  self: [['users', ['update (access bypassed)']]],
  var: [
    ['forms', ['read (access bypassed)']],
    ['users', ['delete (access bypassed)']],
  ],
  wrapped: [['forms', ['update (access bypassed)']]],
  picked: [['pages', ['create (access bypassed)']]],
  borrowed: [['users', ['delete (access bypassed)']]],
  awaited: [
    ['events', ['update (access bypassed)']],
    ['posts', ['read (access bypassed)']],
  ],
  decoy: [['media', ['delete (access bypassed)']]],
}

/** The rows of `expected` the finder misses: a collection, or an operation on it. */
function missing(found, expected) {
  const byCollection = new Map(found.map((row) => [row.collection, row.operations]))
  return expected.flatMap(([collection, operations]) =>
    operations
      .filter((operation) => !(byCollection.get(collection) ?? []).includes(operation))
      .map((operation) => `${collection}: ${operation}`),
  )
}

describe('parity with the finder before ports were followed (#2016)', () => {
  it.each(Object.keys(MAIN))('finds at least what it found for the tool %s', (name) => {
    expect(missing(reach(TOOLS, name), MAIN[name])).toEqual([])
  })
})
