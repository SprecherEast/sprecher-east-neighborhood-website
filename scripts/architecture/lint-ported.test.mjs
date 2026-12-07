import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

import { PORTED_AREAS } from './model.mjs'

/*
 * An area whose use cases reach storage only through their port (PORTED_AREAS; Events is the pilot,
 * #1777) is held to L3, L4 and L12 by lint, with no exceptions: lint is run on small sources at real
 * paths, so each test fails if its rule stops firing.
 */
const eslint = new ESLint({ cwd: process.cwd() })

async function messagesFor(filePath, source) {
  const [result] = await eslint.lintText(`${source}\nexport const x = 1\n`, { filePath })
  return result.messages.filter((m) => m.ruleId === 'boundaries/dependencies').map((m) => m.message)
}

const USE_CASE = 'src/modules/events/use-cases/example.ts'

describe('the ported areas', () => {
  it('include Events, the pilot', () => {
    expect(PORTED_AREAS).toContain('events')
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

  it('still lets an area not yet on its port import data/', async () => {
    const source = "import { findPost } from '../data/queries'"
    expect(await messagesFor('src/modules/news/use-cases/example.ts', source)).toEqual([])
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
    expect(await messagesFor(USE_CASE, source)).toEqual([expect.stringContaining('(L3)')])
  })

  it('lets it use the kernel and platform/service', async () => {
    for (const source of [
      "import { startOfToday } from '@/platform/lib/timezone'",
      "import { runUseCase } from '@/platform/service/runUseCase'",
    ]) {
      expect(await messagesFor(USE_CASE, source), source).toEqual([])
    }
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
