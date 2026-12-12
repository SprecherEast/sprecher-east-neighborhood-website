import { EventEmitter } from 'node:events'
import { describe, expect, it } from 'vitest'

import { createSteps } from './steps.mjs'

function fakeProcess() {
  const process = new EventEmitter()
  process.exitCode = undefined
  return process
}

function setup() {
  const process = fakeProcess()
  const lines = []
  const steps = createSteps({ process, write: (line) => lines.push(line) })
  return { process, lines, steps }
}

describe('createSteps', () => {
  it('says nothing when every step finished', () => {
    const { process, lines, steps } = setup()

    steps.begin('reading the source')
    steps.begin('writing the pages')
    steps.finish()
    process.emit('exit', 0)

    expect(lines).toEqual([])
  })

  it('names the step still open when the process exits, as Node does when an import never settles', () => {
    const { process, lines, steps } = setup()

    steps.begin('loading the AI agent tools module')
    // Node reports 0 to the exit handlers and sets 13 afterwards for an await that never settles
    process.emit('exit', 0)

    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('loading the AI agent tools module')
    expect(lines[0]).toMatch(/never finished|did not finish/)
  })

  it('names the step when the generator fails with an error', () => {
    const { process, lines, steps } = setup()

    steps.begin('rendering the pages')
    process.emit('exit', 1)

    expect(lines[0]).toContain('rendering the pages')
  })

  it('keeps only the latest step', () => {
    const { process, lines, steps } = setup()

    steps.begin('first')
    steps.begin('second')
    process.emit('exit', 1)

    expect(lines[0]).toContain('second')
    expect(lines[0]).not.toContain('first')
  })
})
