import type { CollectionSlug, Payload, SanitizedConfig } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import { block, p, root } from '@/platform/lib/lexicalNodes'
import { RETENTION_QUEUE } from '@/platform/payload/retentionJobs'
import {
  type Account,
  bootPayload,
  createAccount,
  NO_REVALIDATE,
  requestAs,
} from '@/platform/payload/testing/inMemoryPayload'
import { createMcpKey, mcpClient } from '@/platform/payload/testing/mcpRequest'

/**
 * The follow-ups list as the site is configured (#2284), on in-memory SQLite: the hourly job puts
 * every date of a published timeline on it and follows an edit, a draft's dates stay off it, a
 * deleted item takes its follow-ups with it, an AI agent reads and saves it through the connector,
 * and only staff open it in Admin. Each rule on its own: the tests beside the agents area's code.
 */

const KEY = 'follow-ups-key-0123456789abcdef'
let payload: Payload
let config: SanitizedConfig
let editor: Account
let resident: Account

beforeAll(async () => {
  ;({ payload, config } = await bootPayload())
  const admin = await createAccount(payload, 'admin', 'ana')
  editor = await createAccount(payload, 'editor', 'eddie')
  resident = await createAccount(payload, 'resident', 'rae')
  const scout = await createAccount(payload, 'agent', 'scout')
  await createMcpKey(payload, admin, scout.id, KEY)
}, 60_000)

/** A timeline as the site takes it: 2 milestones or more, and only the first open one "Next up". */
const timeline = (...entries: [date: string, title: string, status?: string][]) =>
  root([
    p('Road work on Milwaukee Street.'),
    block('dates', {
      blockType: 'timeline',
      entries: entries.map(([date, title, status], i) => ({
        id: `m${i}`,
        date,
        title,
        status: status ?? (i === entries.findIndex(([, , set]) => !set) ? 'next' : 'later'),
      })),
    }),
  ]) as never

const post = (slug: string, content: never, status: 'published' | 'draft' = 'published') =>
  payload.create({
    collection: 'posts',
    data: {
      title: slug,
      slug,
      content,
      _status: status,
      publishedAt: '2027-01-02T12:00:00.000Z',
    },
    draft: status === 'draft',
    overrideAccess: true,
    context: NO_REVALIDATE,
  })

const remove = (collection: CollectionSlug, id: number) =>
  payload.delete({ collection, id, overrideAccess: true, context: NO_REVALIDATE })

/** Runs the hourly job the way the site's own runner does. */
async function runHourlyJob() {
  await payload.jobs.queue({ task: 'syncTimelineFollowUps', input: {}, queue: RETENTION_QUEUE })
  await payload.jobs.run({ queue: RETENTION_QUEUE })
}

const list = async () =>
  (await payload.find({ collection: 'follow-ups', sort: 'id', depth: 0, overrideAccess: true }))
    .docs

const checks = async () => (await list()).map(({ check }) => check)

const agent = async (name: string, args: Record<string, unknown>) => {
  const { text, isError } = await mcpClient(config).tool(name, args, KEY)
  return { isError, answer: isError ? text : JSON.parse(text) }
}

describe('the follow-ups list', () => {
  it('fills from the published timelines, follows an edit, and goes with its post', async () => {
    const road = await post(
      'road-work',
      timeline(['Jan 5, 2027', 'Plans shown', 'done'], ['Feb 15, 2027', 'Work starts']),
    )
    await post(
      'not-yet',
      timeline(['Mar 1, 2027', 'Not public'], ['May 1, 2027', 'Nor this']),
      'draft',
    )
    await runHourlyJob()
    const [row, ...others] = await list()
    expect(others).toEqual([])
    expect(row).toMatchObject({
      check: 'Feb 15, 2027: Work starts',
      nextLook: '2027-02-15T12:00:00.000Z',
      status: 'open',
      item: { relationTo: 'posts', value: road.id },
    })
    expect(row?.lookAt.endsWith('/posts/road-work')).toBe(true)

    await payload.update({
      collection: 'posts',
      id: road.id,
      data: { content: timeline(['Mar 2, 2027', 'Work starts'], ['Spring 2027', 'Road opens']) },
      overrideAccess: true,
      context: NO_REVALIDATE,
    })
    await runHourlyJob()
    expect(await checks()).toEqual(['Mar 2, 2027: Work starts', 'Spring 2027: Road opens'])

    await remove('posts', road.id)
    expect(await list()).toEqual([])
  })

  it('asks nothing more of a date an editor marked cancelled or moved (#2291)', async () => {
    const { id } = await post(
      'street-fair',
      timeline(
        ['Mar 1, 2027', 'Planning night', 'cancelled'],
        ['May 1, 2027', 'The fair', 'moved'],
        ['Jun 5, 2027', 'The fair, new date'],
      ),
    )
    await runHourlyJob()
    expect(await checks()).toEqual(['Jun 5, 2027: The fair, new date'])
    await remove('posts', id)
  })

  it('takes an event’s dates too, and lets go of them when it is deleted', async () => {
    const event = await payload.create({
      collection: 'events',
      data: {
        title: 'Hearing',
        slug: 'hearing',
        date: '2027-05-01T00:00:00.000Z',
        content: timeline(
          ['Mar 1, 2027', 'Sign-up opens', 'done'],
          ['Apr 20, 2027', 'Sign-up closes'],
        ),
        _status: 'published',
      },
      overrideAccess: true,
      context: NO_REVALIDATE,
    })
    await runHourlyJob()
    expect(await checks()).toEqual(['Apr 20, 2027: Sign-up closes'])
    await remove('events', event.id)
    expect(await list()).toEqual([])
  })

  it('is read and kept by an agent through the connector, in one call each', async () => {
    const { id } = await post(
      'rates',
      timeline(['Jan 31, 2027', 'First bill', 'done'], ['Jun 1, 2027', 'Second bill']),
    )
    await runHourlyJob()
    const rates = {
      check: 'Are the 2028 rates out?',
      lookAt: 'https://city.example/rates',
      nextLook: '2027-12-01',
      expected: 'Early December',
      item: { collection: 'posts', id },
    }
    const saved = await agent('saveFollowUps', { followUps: [rates, rates] })
    expect(saved.answer.followUps).toMatchObject([
      { status: 'added' },
      { status: 'already-listed' },
    ])

    const { answer } = await agent('findFollowUps', {})
    expect(answer.followUps).toMatchObject([
      { check: 'Jun 1, 2027: Second bill', fromTimeline: true },
      { ...rates, fromTimeline: false, item: { title: 'rates', path: '/posts/rates' } },
    ])

    const own = answer.followUps[1].id
    await agent('saveFollowUps', { followUps: [{ id: own, status: 'handled' }] })
    expect((await agent('findFollowUps', {})).answer.open).toBe(1)

    const refused = await agent('saveFollowUps', {
      followUps: [{ ...rates, item: { collection: 'posts', id: 9999 } }],
    })
    expect(refused.isError).toBe(true)
    expect(refused.answer).toContain('not published')
    await remove('posts', id)
    expect(await list()).toEqual([])
  })

  it('opens in Admin for staff only', async () => {
    const readAs = async (user?: Account) =>
      payload.find({
        collection: 'follow-ups',
        req: await requestAs(payload, user),
        overrideAccess: false,
      })
    await expect(readAs(editor)).resolves.toMatchObject({ totalDocs: 0 })
    await expect(readAs(resident)).rejects.toThrow()
    await expect(readAs()).rejects.toThrow()
  })
})
