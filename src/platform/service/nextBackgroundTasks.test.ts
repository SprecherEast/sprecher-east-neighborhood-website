import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'

// Next's `after()` is replaced by a queue: what it was given runs when the test sends the answer
const next = vi.hoisted(() => ({ after: [] as Array<() => unknown> }))
vi.mock('next/server', () => ({ after: (task: () => unknown) => void next.after.push(task) }))

import { nextBackgroundTasks } from './nextBackgroundTasks'

let log: MockInstance

beforeEach(() => {
  next.after.length = 0
  log = vi.spyOn(console, 'error').mockImplementation(() => {})
})

/** Runs what was handed to `after()`, as Next does once the response is sent. */
const sendTheAnswer = () => Promise.all(next.after.splice(0).map((task) => task()))

describe('nextBackgroundTasks', () => {
  it('hands the work to Next’s after(), so it runs only once the answer has gone out', async () => {
    const work = vi.fn(async () => 'sent')

    nextBackgroundTasks.run('Passkey added note', work)

    expect(work).not.toHaveBeenCalled()
    expect(next.after).toHaveLength(1)
    await sendTheAnswer()
    expect(work).toHaveBeenCalledOnce()
    expect(log).not.toHaveBeenCalled()
  })

  it('logs a failure under the task’s name with only the error’s class, and never throws', async () => {
    const error = new TypeError('Failed to send to ada@example.com')
    nextBackgroundTasks.run('Passkey added note', () => Promise.reject(error))

    await expect(sendTheAnswer()).resolves.toEqual([undefined])

    expect(log).toHaveBeenCalledExactlyOnceWith(
      'Passkey added note failed on the server (TypeError)',
    )
    expect(JSON.stringify(log.mock.calls)).not.toContain('ada@example.com')
  })
})
