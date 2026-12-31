import path from 'node:path'

import { ESLint } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

import { RAW_DATA } from '../../eslint.boundaries.config.mjs'
import { PORTED_AREAS } from './model.mjs'

/*
 * Every area is held to L3, L4 and L12 by lint (#1820); an area whose use cases reach storage only
 * through their port (PORTED_AREAS; Events is the pilot, #1777; Roadmap, #1910, Directory, #1863,
 * Contact forms, #2004, Accounts, #1909, Site pages, #1920, News, #1877, and AI agent access, #1939,
 * follow, the last of the nine) has no entry in the baseline, so no exceptions. Lint is run on small
 * sources at real paths, so each test fails if its rule stops firing.
 */
const eslint = new ESLint({ cwd: process.cwd() })

async function messagesFor(filePath, source) {
  const [result] = await eslint.lintText(`${source}\nexport const x = 1\n`, { filePath })
  return result.messages.filter((m) => m.ruleId === 'boundaries/dependencies').map((m) => m.message)
}

const USE_CASE = 'src/modules/events/application/example.ts'

// The first lint loads the whole config and its plugins: warm it up outside the cases' time limit
beforeAll(() => eslint.lintText('', { filePath: USE_CASE }), 60_000)

describe('the ported areas', () => {
  it('include Events, the pilot, and Roadmap', () => {
    expect(PORTED_AREAS).toEqual(expect.arrayContaining(['events', 'roadmap']))
  })

  it('include Email verification (#1887)', () => {
    expect(PORTED_AREAS).toContain('verification')
  })

  it('include Directory (#1863)', () => {
    expect(PORTED_AREAS).toContain('directory')
  })

  it('include Contact forms (#2004)', () => {
    expect(PORTED_AREAS).toContain('contact')
  })

  it('include Accounts (#1909)', () => {
    expect(PORTED_AREAS).toContain('accounts')
  })

  it('include Site pages (#1920)', () => {
    expect(PORTED_AREAS).toContain('site')
  })

  it('include News (#1877)', () => {
    expect(PORTED_AREAS).toContain('news')
  })

  it('include AI agent access (#1939)', () => {
    expect(PORTED_AREAS).toContain('agents')
  })
})

describe('AI agent access (#1939): its use cases and entry files reach storage and the OAuth library only through the ports', () => {
  const AGENTS_USE_CASE = 'src/modules/agents/application/runs/example.ts'

  it.each([
    ["import { payloadRunLog } from '../../data/runs/runLog'", '(L4)'],
    ["import { agentsAdapter } from '../../data/adapter'", '(L4)'],
    ["import { payloadRunLog } from '@/modules/agents/data/runs/runLog'", '(L4)'],
    ["import { inMemoryRunLog } from '../../testing/inMemoryRunLog'", '(L4)'],
    // the OAuth library sits behind the AuthorizationServer port, hashing behind the stores
    ["import OAuth2Server from '@node-oauth/oauth2-server'", '(L3)'],
    ["import { createHmac } from 'node:crypto'", '(L3)'],
    ["import type { PayloadRequest } from 'payload'", '(L3)'],
    ["import 'server-only'", '(L3)'],
  ])('fails a use case that does %s', async (source, rule) => {
    expect(await messagesFor(AGENTS_USE_CASE, source)).toEqual([expect.stringContaining(rule)])
  })

  it.each([
    "import OAuth2Server from '@node-oauth/oauth2-server'",
    "import { createHmac } from 'node:crypto'",
    "import type { Where } from 'payload'",
  ])('fails a domain file that does %s (L1)', async (source) => {
    expect(await messagesFor('src/modules/agents/domain/oauth/example.ts', source)).toEqual([
      expect.stringContaining('L1)'),
    ])
  })

  it.each([
    ['server.ts', "import { payloadViewers } from './data/oauth/viewer'"],
    ['actions.ts', "import { signedConsentTickets } from './data/oauth/consentTickets'"],
    ['cms.ts', "import { payloadRunLog } from './data/runs/runLog'"],
  ])('fails a %s that reaches a raw data/ file (L12)', async (entry, source) => {
    expect(await messagesFor(`src/modules/agents/${entry}`, source)).toEqual([
      expect.stringContaining('(L12)'),
    ])
  })

  it('lets the entry files bind the adapter, a use case use the port and data/ the OAuth library', async () => {
    const bind = "import { agentsAdapter } from './data/adapter'"
    for (const entry of ['server.ts', 'actions.ts', 'cms.ts']) {
      expect(await messagesFor(`src/modules/agents/${entry}`, bind), entry).toEqual([])
    }
    const port = "import type { RunLog } from '../../domain/ports'"
    expect(await messagesFor(AGENTS_USE_CASE, port)).toEqual([])
    const library = "import OAuth2Server from '@node-oauth/oauth2-server'"
    expect(await messagesFor('src/modules/agents/data/oauth/example.ts', library)).toEqual([])
  })
})

describe('News (#1877): its use cases and entry files reach data/ only through the port', () => {
  it.each([
    "import { findSearchResults } from '../data/queries'",
    "import { newsAdapter } from '../data/adapter'",
    "import type { StoredTopIssuesBlock } from '../data/mappers'",
  ])('fails a use case that does %s (L4)', async (source) => {
    expect(await messagesFor('src/modules/news/application/example.ts', source)).toEqual([
      expect.stringContaining('(L4)'),
    ])
  })

  it.each([
    "export { findSearchResults } from './data/queries'",
    "export { toTopIssuesBlockProps } from './data/mappers'",
    "import { searchMatch } from './data/filters'",
  ])('fails a server.ts that does %s (L12)', async (source) => {
    expect(await messagesFor('src/modules/news/server.ts', source)).toEqual([
      expect.stringContaining('(L12)'),
    ])
  })

  it('lets server.ts and actions.ts bind the adapter, and a use case use the port', async () => {
    for (const entry of ['server.ts', 'actions.ts']) {
      const source = "import { newsAdapter } from './data/adapter'"
      expect(await messagesFor(`src/modules/news/${entry}`, source), entry).toEqual([])
    }
    const port = "import type { SearchIndex } from '../domain/ports'"
    expect(await messagesFor('src/modules/news/application/example.ts', port)).toEqual([])
  })
})

describe('Site pages (#1920): its use cases, entry files and screens reach data/ only through the port', () => {
  const SITE_USE_CASE = 'src/modules/site/application/example.ts'

  it.each([
    ["import { getFooterContent } from '../data/globals'", '(L4)'],
    ["import { sitePagesAdapter } from '../data/adapter'", '(L4)'],
    ["import { findRedirect } from '@/modules/site/data/redirects'", '(L4)'],
    // a read is cached where the store is bound, never in the core
    ["import { unstable_cache } from 'next/cache'", '(L3)'],
  ])('fails a use case that does %s', async (source, rule) => {
    expect(await messagesFor(SITE_USE_CASE, source)).toEqual([expect.stringContaining(rule)])
  })

  it.each([
    ['server.ts', "export { listPageSlugs } from './data/pages'"],
    ['server.ts', "import { getHeaderLinks } from './data/globals'"],
    ['cms.ts', "import { findRedirect } from './data/redirects'"],
  ])('fails a %s that reaches a raw data/ file (L12)', async (entry, source) => {
    expect(await messagesFor(`src/modules/site/${entry}`, source)).toEqual([
      expect.stringContaining('(L12)'),
    ])
  })

  it.each([
    "import { getHeaderLinks } from '../data/globals'",
    "import { sitePagesAdapter } from '../data/adapter'",
    "import { resolveLink } from '@/platform/payload/resolveLink'",
  ])('fails a screen that does %s (L10)', async (source) => {
    expect(await messagesFor('src/modules/site/ui/Example.tsx', source)).toEqual([
      expect.stringContaining('(L10)'),
    ])
  })

  it('lets server.ts bind the adapter, a use case use the port and a screen its plain props', async () => {
    const bind = "import { sitePagesAdapter } from './data/adapter'"
    expect(await messagesFor('src/modules/site/server.ts', bind)).toEqual([])
    const port = "import type { NavigationStore } from '../domain/ports'"
    expect(await messagesFor(SITE_USE_CASE, port)).toEqual([])
    const props = "import type { FooterContent } from '../domain/nav'"
    expect(await messagesFor('src/modules/site/ui/Example.tsx', props)).toEqual([])
  })
})

describe('Accounts (#1909): its use cases and entry files reach data/ only through the port', () => {
  it.each([
    "import { accountsAdapter } from '../data/adapter'",
    "import { getCurrentUser } from '../data/session'",
    "import { getCurrentUser } from '@/modules/accounts/data/session'",
  ])('fails a use case that does %s (L4)', async (source) => {
    expect(await messagesFor('src/modules/accounts/application/example.ts', source)).toEqual([
      expect.stringContaining('(L4)'),
    ])
  })

  it.each(['server.ts', 'actions.ts', 'cms.ts'])(
    'fails a %s that imports a raw data/ file (L12), and lets it bind the adapter',
    async (entry) => {
      const file = `src/modules/accounts/${entry}`
      expect(await messagesFor(file, "import { getCurrentUser } from './data/session'")).toEqual([
        expect.stringContaining('(L12)'),
      ])
      expect(await messagesFor(file, "import { accountsAdapter } from './data/adapter'")).toEqual(
        [],
      )
    },
  )
})

describe('Contact forms (#2004): its use cases and entry files reach data/ only through the port', () => {
  it('fails a use case that imports data/ (L4)', async () => {
    const source = "import { submissionStoreFor } from '../data/submissions'"
    expect(await messagesFor('src/modules/contact/application/example.ts', source)).toEqual([
      expect.stringContaining('(L4)'),
    ])
  })

  it('fails a cms.ts that imports a raw data/ file (L12), and lets it bind the adapter', async () => {
    const entry = 'src/modules/contact/cms.ts'
    expect(
      await messagesFor(entry, "import { submissionStoreFor } from './data/submissions'"),
    ).toEqual([expect.stringContaining('(L12)')])
    expect(await messagesFor(entry, "import { contactAdapter } from './data/adapter'")).toEqual([])
  })
})

describe('L4: a ported area’s use case reaches storage only through its port', () => {
  it.each([
    "import { findEventPage } from '../data/queries'",
    "import { eventStore } from '../data/adapter'",
    "import type { StoredEventsThisWeekBlock } from '../data/mappers'",
    "import { findEventPage } from '@/modules/events/data/queries'",
  ])('fails %s', async (source) => {
    expect(await messagesFor(USE_CASE, source)).toEqual([expect.stringContaining('(L4)')])
  })

  it('lets it use the port and the domain', async () => {
    expect(
      await messagesFor(USE_CASE, "import type { EventStore } from '../domain/ports'"),
    ).toEqual([])
  })
})

describe('L3: a ported area’s use case imports no framework and no adapter', () => {
  it.each([
    "import 'server-only'",
    "import { cache } from 'react'",
    "import { draftMode } from 'next/headers'",
    "import type { Metadata } from 'next'",
    "import type { Payload } from 'payload'",
    "import type { Event } from '@/payload-types'",
    "import { PUBLISHED } from '@/platform/payload/published'",
    "import { RichText } from '@/platform/richtext/RichText'",
  ])('fails %s', async (source) => {
    expect(await messagesFor(USE_CASE, source)).toEqual([expect.stringContaining('L3')])
  })

  it('lets it use the kernel and platform/service', async () => {
    for (const source of [
      "import { startOfToday } from '@/platform/lib/timezone'",
      "import { runUseCase } from '@/platform/service/runUseCase'",
      "import { logServerFailure, runAction, runUseCase } from '@/platform/service'",
      "import { runAction } from '../../../platform/service'",
    ]) {
      expect(await messagesFor(USE_CASE, source), source).toEqual([])
    }
  })
})

describe('Only an area’s entry files bind a framework adapter of platform/service (#1837, #1909)', () => {
  // The folder's entry and each adapter's own file, by alias and by relative path: the rule holds the
  // folder, so a deep import (or a new adapter dropped in it) is refused like the entry
  const ADAPTERS = [
    "import { nextBackgroundTasks } from '@/platform/service/next'",
    "import { oncePerRequest, oncePerRequestByValue } from '@/platform/service/next'",
    "import { nextBackgroundTasks } from '@/platform/service/next/nextBackgroundTasks'",
    "import { oncePerRequest } from '@/platform/service/next/requestMemo'",
    "import { nextBackgroundTasks } from '../../../platform/service/next/nextBackgroundTasks'",
    "import { oncePerRequestByValue } from '../../../platform/service/next/requestMemo'",
  ]

  it.each(ADAPTERS)('fails a use case that does %s', async (source) => {
    expect(await messagesFor(USE_CASE, source)).toEqual([expect.stringContaining('L3')])
  })

  it.each(ADAPTERS)('fails a domain file that does %s', async (source) => {
    const messages = await messagesFor('src/modules/events/domain/example.ts', source)
    expect(messages).toEqual([expect.stringContaining('L1')])
  })

  // Only an area's entry files bind them (#1909): data/ (L6), cms/ (L7) and ui/ (L10) refuse them
  // too, so Next.js can't come back into a layer through an adapter of our own
  it.each([
    ['src/modules/accounts/data/example.ts', 'L6'],
    ['src/modules/accounts/cms/example.ts', 'L7'],
    ['src/modules/accounts/ui/Example.tsx', 'L10'],
  ])('fails %s binding one (%s)', async (file, rule) => {
    for (const source of ADAPTERS) {
      expect(await messagesFor(file, source), source).toEqual([expect.stringContaining(rule)])
    }
  })

  it('lets data/ use the framework-free entry of platform/service', async () => {
    const source = "import { logServerFailure } from '@/platform/service'"
    expect(await messagesFor('src/modules/accounts/data/example.ts', source)).toEqual([])
  })

  it.each(['server.ts', 'actions.ts'])('lets %s bind the adapters', async (entry) => {
    // an entry file sits one folder above application/, so its relative path is one step shorter
    for (const source of ADAPTERS.map((s) => s.replace('../../../', '../../'))) {
      expect(await messagesFor(`src/modules/accounts/${entry}`, source), source).toEqual([])
    }
  })
})

describe('Roadmap is held to the same rules', () => {
  const ROADMAP_USE_CASE = 'src/modules/roadmap/application/example.ts'

  it.each([
    ["import { fetchRawPlan } from '../data/github'", 'L4'],
    ["import 'server-only'", 'L3'],
    ["import { cache } from 'react'", 'L3'],
    ["import { PHASE_PRODUCTION_BUILD } from 'next/constants'", 'L3'],
  ])('fails %s', async (source, rule) => {
    expect(await messagesFor(ROADMAP_USE_CASE, source)).toEqual([expect.stringContaining(rule)])
  })

  it('lets its use case use the port, and its entry file bind the adapter', async () => {
    expect(
      await messagesFor(ROADMAP_USE_CASE, "import type { PlanSource } from '../domain/ports'"),
    ).toEqual([])
    expect(
      await messagesFor(
        'src/modules/roadmap/server.ts',
        "import { roadmapAdapter } from './data/adapter'",
      ),
    ).toEqual([])
  })
})

describe('L12: a ported area’s entry files reach data/ only by binding its adapter', () => {
  it.each(['server.ts', 'actions.ts'])('lets %s import the adapter', async (entry) => {
    const source = "import { eventStore } from './data/adapter'"
    expect(await messagesFor(`src/modules/events/${entry}`, source)).toEqual([])
  })

  it.each([
    ['server.ts', "export { listEventSlugs } from './data/queries'"],
    ['server.ts', "import { findEventsInWindow } from './data/thisWeek'"],
    ['actions.ts', "import { findCategoryIdBySlug } from './data/categories'"],
  ])('fails %s reaching a raw data/ function', async (entry, source) => {
    expect(await messagesFor(`src/modules/events/${entry}`, source)).toEqual([
      expect.stringContaining('(L12)'),
    ])
  })
})

describe('Directory’s entry file reaches data/ only by binding its adapter (#1863)', () => {
  const SERVER = 'src/modules/directory/server.ts'

  it('lets server.ts import the adapter', async () => {
    const source = "import { directoryAdapter } from './data/adapter'"
    expect(await messagesFor(SERVER, source)).toEqual([])
  })

  it.each([
    "import { payloadDirectoryStore } from './data/queries'",
    "export { toFaqEntry } from './data/mappers'",
    "import { findFaqEntries } from '@/modules/directory/data/queries'",
  ])('fails %s', async (source) => {
    expect(await messagesFor(SERVER, source)).toEqual([expect.stringContaining('(L12)')])
  })
})

describe('Email verification’s use case is held to L3 and L4 too (#1887)', () => {
  const CASE = 'src/modules/verification/application/example.ts'

  it.each([
    ["import 'server-only'", 'L3'],
    ["import { payloadConfirmationStore } from '../data/confirmationStore'", '(L4)'],
  ])('fails %s', async (source, rule) => {
    expect(await messagesFor(CASE, source)).toEqual([expect.stringContaining(rule)])
  })

  it('lets it use its port', async () => {
    expect(
      await messagesFor(CASE, "import type { ConfirmationStore } from '../domain/ports'"),
    ).toEqual([])
  })
})

describe('L4: a ported area’s use case never imports testing/', () => {
  it('fails a use case that imports the fake', async () => {
    const source = "import { inMemoryEventStore } from '../testing/inMemoryEventStore'"
    expect(await messagesFor(USE_CASE, source)).toEqual([expect.stringContaining('(L4)')])
  })

  it('lets the use case’s test pass the fake', async () => {
    const source = "import { inMemoryEventStore } from '../testing/inMemoryEventStore'"
    expect(await messagesFor('src/modules/events/application/example.test.ts', source)).toEqual([])
  })
})

describe('L12: the scan and lint exempt the same adapter file', () => {
  it('treats every data/ file but data/adapter.ts as raw, data/adapter.tsx included', () => {
    const raw = (file) => RAW_DATA.some((glob) => path.matchesGlob(file, glob))
    expect(raw('data/queries.ts')).toBe(true)
    expect(raw('data/adapter.tsx')).toBe(true)
    expect(raw('data/nested/adapter.ts')).toBe(true)
    expect(raw('data/adapter.ts')).toBe(false)
  })
})

describe('L12: the adapter file exports only the area’s adapter', () => {
  const ADAPTER = 'src/modules/events/data/adapter.ts'
  const syntax = async (source) => {
    const [result] = await eslint.lintText(`${source}\n`, { filePath: ADAPTER })
    return result.messages.filter((m) => m.ruleId === 'no-restricted-syntax').map((m) => m.message)
  }
  const HEADER = "import type { EventsAdapter } from '../domain/ports'\nconst x = {} as never\n"

  it('accepts one constant typed by the adapter type', async () => {
    expect(await syntax(`${HEADER}export const eventsAdapter: EventsAdapter<never> = x`)).toEqual(
      [],
    )
  })

  it.each([
    "export { findEventPage } from './queries'",
    "export * from './queries'",
    'export default x',
    'export { x }',
    'export function findEventPage() {}',
    'export const eventsAdapter = x',
    'export let eventsAdapter: EventsAdapter<never> = x',
    'export type Raw = string',
    // a raw read typed as a function, or by a port that isn't the adapter
    'export const draftRead: (slug: string) => Promise<null> = x',
    'export const draftRead: EventPreviewStore = x',
    // a second value
    'export const a: EventsAdapter<never> = x, b: EventsAdapter<never> = x',
    'export const eventsAdapter: EventsAdapter<never> = x\nexport const second: EventsAdapter<never> = x',
  ])('refuses %s', async (line) => {
    expect(await syntax(`${HEADER}${line}`)).toContainEqual(expect.stringContaining('(L12)'))
  })
})
