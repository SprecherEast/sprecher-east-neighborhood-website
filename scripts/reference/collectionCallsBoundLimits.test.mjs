import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { findCollectionCalls } from './collectionCalls.mjs'
import { createFixture } from './testProgram.mjs'

/*
 * The limits on following what an entry file binds (#2003): each is what keeps a page from naming
 * collections a task never reaches, so each has a case that fails without it.
 */
const fixture = createFixture('reference-collection-bound-limits-')
const { write, load, root } = fixture
let program

const REQ = `type Api = { find(a: object): void; delete(a: object): void; update(a: object): void }
export type Req = { payload: Api }
`

beforeAll(() => {
  write('src/platform/payload/run.ts', 'export const runIt = (fn: () => unknown) => fn()\n')
  write(
    'src/modules/m/actions/steps.ts',
    `${REQ}export const only = (req: Req) => req.payload.find({ collection: 'forms' })
export const touch = (req: Req) => req.payload.update({ collection: 'users' })
export const wipe = (req: Req) => req.payload.delete({ collection: 'form-submissions' })
`,
  )
  // An entry file that passes a function by name to a factory: it only binds
  write(
    'src/modules/m/cms.ts',
    `import { runIt } from '@/platform/payload/run'
import type { Req } from './actions/steps'
import { wipe } from './actions/steps'
import { make, makeDefault, makeIdDefault, makeNested } from './cms/make'
const flowsFor = (req: Req) => ({
  keep: async () => req.payload.find({ collection: 'forms' }),
  drop: async () => req.payload.delete({ collection: 'form-submissions' }),
})
const makeKeeper = (flows: typeof flowsFor) => (req: Req) => () => flows(req).keep()
export const keeper = makeKeeper(flowsFor)
// An entry file also calls the shared helper, with another function
runIt(() => wipe({} as Req))
make({ keep: wipe })
makeNested({ inner: { keep: wipe } })
makeDefault({ keep: wipe })
makeIdDefault(wipe)
`,
  )
  write(
    'src/modules/m/cms/byName.ts',
    `import { keeper } from '@/modules/m/cms'
import type { Req } from '../actions/steps'
export const byName = {
  slug: 'by-name',
  handler: async ({ req }: { req: Req }) => {
    keeper(req)()
  },
}
`,
  )
  write(
    'src/modules/m/cms/make.ts',
    `import { touch, type Req } from '../actions/steps'
export const make = ({ keep }: { keep: (req: Req) => unknown }) => (req: Req) => keep(req)
export const makeNested = ({ inner: { keep } }: { inner: { keep: (req: Req) => unknown } }) => (req: Req) => keep(req)
type Run = (req: Req) => unknown
export const makeDefault = ({ keep = touch }: { keep?: Run } = {}) => (req: Req) => keep(req)
export const makeIdDefault = (keep: Run = touch) => (req: Req) => keep(req)
export const shadow = ({ keep }: { keep: Run }) => (req: Req, list: Run[]) => list.forEach((keep) => keep(req))
export const outer = (d: { keep: (req: Req) => unknown }, req: Req) => make(d)(req)
export const rec = (k: Run, n: number): Run => (req: Req) => (n ? rec((r) => k(r), n - 1)(req) : k(req))
`,
  )
  write(
    'src/modules/m/cms/viaVariable.ts',
    `import { only, type Req } from '../actions/steps'
import { make } from './make'
export const viaVariable = {
  slug: 'via-variable',
  handler: async ({ req }: { req: Req }) => {
    const deps = { keep: only }
    make(deps)(req)
  },
}
`,
  )
  write(
    'src/modules/m/cms/viaLiteral.ts',
    `import { only, type Req } from '../actions/steps'
import { make } from './make'
export const viaLiteral = {
  slug: 'via-literal',
  handler: async ({ req }: { req: Req }) => {
    make({ keep: only })(req)
  },
}
`,
  )
  write(
    'src/modules/m/cms/viaSpread.ts',
    `import { only, type Req } from '../actions/steps'
import { make } from './make'
export const viaSpread = {
  slug: 'via-spread',
  handler: async ({ req }: { req: Req }) => {
    const deps = { keep: only }
    make({ ...deps })(req)
  },
}
`,
  )
  write(
    'src/modules/m/cms/viaNested.ts',
    `import { only, type Req } from '../actions/steps'
import { makeNested } from './make'
export const viaNested = {
  slug: 'via-nested',
  handler: async ({ req }: { req: Req }) => {
    makeNested({ inner: { keep: only } })(req)
  },
}
`,
  )
  write(
    'src/modules/m/cms/viaOuter.ts',
    `import { only, type Req } from '../actions/steps'
import { outer } from './make'
export const viaOuter = {
  slug: 'via-outer',
  handler: async ({ req }: { req: Req }) => {
    outer({ keep: only }, req)
  },
}
`,
  )
  write(
    'src/modules/m/cms/viaUnknown.ts',
    `import { only, type Req } from '../actions/steps'
import { make } from './make'
export const viaUnknown = {
  slug: 'via-unknown',
  handler: async ({ req }: { req: Req }) => {
    const pick = () => ({ keep: only })
    make(pick())(req)
  },
}
`,
  )
  write(
    'src/modules/m/cms/viaDefault.ts',
    `import { only, touch, type Req } from '../actions/steps'
import { makeDefault } from './make'
export const viaDefault = {
  slug: 'via-default',
  handler: async ({ req }: { req: Req }) => {
    makeDefault()(req)
  },
}
`,
  )
  write(
    'src/modules/m/cms/viaDefaultEmpty.ts',
    `import { only, touch, type Req } from '../actions/steps'
import { makeDefault } from './make'
export const viaDefaultEmpty = {
  slug: 'via-default-empty',
  handler: async ({ req }: { req: Req }) => {
    makeDefault({})(req)
  },
}
`,
  )
  write(
    'src/modules/m/cms/viaIdDefault.ts',
    `import { only, touch, type Req } from '../actions/steps'
import { makeIdDefault } from './make'
export const viaIdDefault = {
  slug: 'via-id-default',
  handler: async ({ req }: { req: Req }) => {
    makeIdDefault()(req)
  },
}
`,
  )
  write(
    'src/modules/m/cms/viaShadow.ts',
    `import { only, touch, type Req } from '../actions/steps'
import { shadow } from './make'
export const viaShadow = {
  slug: 'via-shadow',
  handler: async ({ req }: { req: Req }) => {
    shadow({ keep: only })(req, [touch])
  },
}
`,
  )
  write(
    'src/modules/m/cms/viaRecursive.ts',
    `import { only, type Req } from '../actions/steps'
import { rec } from './make'
export const viaRecursive = {
  slug: 'via-recursive',
  handler: async ({ req }: { req: Req }) => {
    rec(only, 9)(req)
  },
}
`,
  )
  write(
    'src/modules/m/cms/viaTwice.ts',
    `import { only, touch, type Req } from '../actions/steps'
import { outer } from './make'
export const viaTwice = {
  slug: 'via-twice',
  handler: async ({ req }: { req: Req }) => {
    outer({ keep: only }, req)
    outer({ keep: touch }, req)
  },
}
`,
  )
  // Two task files give the shared helper a different function each
  write(
    'src/modules/m/cms/first.ts',
    `import { runIt } from '@/platform/payload/run'
import { only, type Req } from '../actions/steps'
export const first = { slug: 'first', handler: async ({ req }: { req: Req }) => { runIt(() => only(req)) } }
`,
  )
  write(
    'src/modules/n/cms/second.ts',
    `import { runIt } from '@/platform/payload/run'
import { wipe, type Req } from '@/modules/m/actions/steps'
export const second = { slug: 'second', handler: async ({ req }: { req: Req }) => { runIt(() => wipe(req)) } }
`,
  )
  // A parameter that gives a list is followed through it, however the list is read
  write(
    'src/modules/m/cms/listed.ts',
    `import type { Req } from '../actions/steps'
export type Flows = { run(): Promise<void> }
export const listedTask = (flowsFor: (req: Req) => Flows) => ({
  slug: 'listed',
  handler: async ({ req }: { req: Req }) => { await flowsFor(req).run() },
})
export const makeFlows = ({ keepersFor }: { keepersFor: (req: Req) => Array<(req: Req) => unknown> }) => {
  const flowsFor = (req: Req): Flows => ({ run: async () => { keepersFor(req).map((keeper) => keeper(req)) } })
  return { listedTask: listedTask(flowsFor) }
}
`,
  )
  // A call outside an entry file binds nothing for the site
  write(
    'src/modules/n/cms/other.ts',
    `import { wipe } from '@/modules/m/actions/steps'
import { makeFlows } from '@/modules/m/cms/listed'
export const other = makeFlows({ keepersFor: () => [wipe] })
`,
  )
  write(
    'src/payload.config.ts',
    `import { only } from '@/modules/m/actions/steps'
import { makeFlows } from '@/modules/m/cms/listed'
export const { listedTask } = makeFlows({ keepersFor: () => [only] })
`,
  )
  program = load()
}, 60_000)

afterAll(() => fixture.cleanup())

const known = new Set(['forms', 'form-submissions', 'users'])
const reach = (entry, name) =>
  findCollectionCalls(program, root, entry, { name, knownSlugs: known }).map((c) => [
    c.collection,
    c.operations,
  ])

describe('the limits on what an entry file binds (#2003)', () => {
  it('does not follow what a call in an entry file passes by name: it only binds it', () => {
    expect(reach('src/modules/m/cms/byName.ts', 'by-name')).toEqual([
      ['forms', ['read (access bypassed)']],
    ])
  })

  it('uses the argument a call gave a parameter, not what an entry file passes', () => {
    expect(reach('src/modules/m/cms/first.ts', 'first')).toEqual([
      ['forms', ['read (access bypassed)']],
    ])
    expect(reach('src/modules/n/cms/second.ts', 'second')).toEqual([
      ['form-submissions', ['delete (access bypassed)']],
    ])
  })

  it('follows an argument given as a variable, a literal, a spread, a nested pattern or an outer parameter', () => {
    for (const [file, name] of [
      ['viaVariable', 'via-variable'],
      ['viaLiteral', 'via-literal'],
      ['viaSpread', 'via-spread'],
      ['viaNested', 'via-nested'],
      ['viaOuter', 'via-outer'],
    ]) {
      expect(reach(`src/modules/m/cms/${file}.ts`, name)).toEqual([
        ['forms', ['read (access bypassed)']],
      ])
    }
  })

  it('reads a missing argument or key as the default, never as what entry files pass', () => {
    for (const [file, name] of [
      ['viaDefault', 'via-default'],
      ['viaDefaultEmpty', 'via-default-empty'],
      ['viaIdDefault', 'via-id-default'],
    ]) {
      expect(reach(`src/modules/m/cms/${file}.ts`, name), file).toEqual([
        ['users', ['update (access bypassed)']],
      ])
    }
  })

  it('tells a callback’s own parameter from an outer one of the same name', () => {
    const found = reach('src/modules/m/cms/viaShadow.ts', 'via-shadow').map(([c]) => c)
    expect(found).not.toContain('forms')
  })

  it('keeps what two calls through one forwarding function give apart', () => {
    expect(reach('src/modules/m/cms/viaTwice.ts', 'via-twice')).toEqual([
      ['forms', ['read (access bypassed)']],
      ['users', ['update (access bypassed)']],
    ])
  })

  it('names an argument it cannot resolve as not followed, with no guess and no empty row', () => {
    const found = findCollectionCalls(program, root, 'src/modules/m/cms/viaUnknown.ts', {
      name: 'via-unknown',
      knownSlugs: known,
    })
    expect(found.map((c) => [c.collection, c.port, c.file])).toEqual([
      [undefined, 'keep', 'src/modules/m/cms/make.ts'],
    ])
  })

  it('ends at a function that calls itself and wraps its parameter, and names the parameter', () => {
    const found = findCollectionCalls(program, root, 'src/modules/m/cms/viaRecursive.ts', {
      name: 'via-recursive',
      knownSlugs: known,
    })
    expect(found.map((c) => [c.collection, c.port, c.file])).toEqual([
      ['forms', undefined, undefined],
      [undefined, 'k', 'src/modules/m/cms/make.ts'],
    ])
  })

  it('takes a parameter’s value from calls in entry files only', () => {
    // `other.ts` hands `wipe` to the same factory; it is no entry file, so `form-submissions`
    // (what `wipe` deletes) stays out
    expect(reach('src/modules/m/cms/listed.ts', 'listed').map(([c]) => c)).not.toContain(
      'form-submissions',
    )
  })

  it('follows a list the parameter gives, read with `map` as well as `for…of`', () => {
    expect(reach('src/modules/m/cms/listed.ts', 'listed')).toEqual([
      ['forms', ['read (access bypassed)']],
    ])
  })
})
