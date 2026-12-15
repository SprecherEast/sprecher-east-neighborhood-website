import { afterEach, describe, expect, it, vi } from 'vitest'

import type * as platformService from '@/platform/service/next'

/**
 * The Roadmap composition root: it reads the plan once per request, hands the use case the time,
 * and gives an empty plan only while building. The adapter is the in-memory fake.
 */

const NOW = new Date('2026-11-09T12:00:00.000Z')
const read = vi.hoisted(() => vi.fn())

vi.mock('../data/adapter', async () => {
  const { fakeIssue, fakeMilestone, inMemoryPlanSource } = await import('./inMemoryPlanSource')
  const source = inMemoryPlanSource({
    milestones: [fakeMilestone({ number: 1 })],
    epics: [
      {
        epic: fakeIssue({ number: 10, labels: ['epic'], milestoneNumber: 1 }),
        children: [fakeIssue({ number: 11 })],
      },
    ],
  })
  return {
    roadmapAdapter: {
      plan: {
        read: async () => {
          read()
          return source.read()
        },
      },
    },
  }
})

vi.mock('@/platform/service/next', async (importOriginal) => ({
  ...(await importOriginal<typeof platformService>()),
  // Outside a request, React's `cache` calls through; one request is one call of the memo
  oncePerRequest: <A extends unknown[], R>(fn: (...args: A) => R) => {
    let once: R | undefined
    return (...args: A) => (once ??= fn(...args))
  },
}))

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.resetModules()
  read.mockClear()
})

async function root() {
  vi.useFakeTimers({ now: NOW })
  return import('../server')
}

describe('the Roadmap composition root', () => {
  it('reads the plan once for everything a request asks', async () => {
    const { getPlan, listMissionNumbers, listPlanIssueNumbers } = await root()

    await getPlan()
    expect(await listMissionNumbers()).toEqual([1])
    expect(await listPlanIssueNumbers()).toEqual([10, 11])

    expect(read).toHaveBeenCalledTimes(1)
  })

  it('hands the use case the time the plan was read at', async () => {
    const { getPlan, getMissionFromAddress } = await root()

    expect((await getPlan()).generatedAt).toBe(NOW.toISOString())
    expect(await getMissionFromAddress('1')).toMatchObject({ mission: { number: 1 }, now: NOW })
    expect(await getMissionFromAddress('2')).toBeUndefined()
  })

  it('fails an unreadable source at run time, and gives an empty plan only while building', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const failing = async () => {
      vi.doMock('../data/adapter', () => ({
        roadmapAdapter: {
          plan: { read: async () => Promise.reject(new Error('GitHub answered 403')) },
        },
      }))
      return root()
    }

    await expect((await failing()).getPlan()).rejects.toThrow('GitHub answered 403')

    vi.resetModules()
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    expect(await (await failing()).getPlan()).toMatchObject({ milestones: [], unscheduled: [] })
  })
})
