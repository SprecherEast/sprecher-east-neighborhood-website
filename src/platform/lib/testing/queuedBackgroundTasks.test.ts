import { describe, expect, it } from 'vitest'

import { queuedBackgroundTasks } from './queuedBackgroundTasks'

describe('queuedBackgroundTasks', () => {
  it('runs nothing until the test says the answer has gone out', async () => {
    const tasks = queuedBackgroundTasks()
    const ran: string[] = []

    tasks.run('First note', async () => void ran.push('first'))
    tasks.run('Second note', async () => void ran.push('second'))

    expect(ran).toEqual([])
    expect(tasks.queued).toEqual(['First note', 'Second note'])
    await tasks.runAll()
    expect(ran).toEqual(['first', 'second'])
    expect(tasks.queued).toEqual([])
  })

  it('notes a failure under the task’s name and never throws, then runs the rest', async () => {
    const tasks = queuedBackgroundTasks()
    let later = false

    tasks.run('Passkey added note', () => Promise.reject(new Error('SMTP down')))
    tasks.run('Later note', async () => {
      later = true
    })

    await expect(tasks.runAll()).resolves.toBeUndefined()
    expect(tasks.failed).toEqual(['Passkey added note'])
    expect(later).toBe(true)
  })

  it('runs work queued while it runs, as each task finishes', async () => {
    const tasks = queuedBackgroundTasks()
    tasks.run('Outer', async () => tasks.run('Inner', async () => undefined))

    await tasks.runAll()

    expect(tasks.queued).toEqual([])
    expect(tasks.failed).toEqual([])
  })
})
