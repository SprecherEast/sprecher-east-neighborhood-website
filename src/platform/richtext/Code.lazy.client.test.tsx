// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

// The App Router's `next/dynamic` (Next aliases it there), so the lazy entry suspends as it does on a
// page, rather than through the Pages Router's loader that plain `next/dynamic` resolves to here
vi.mock('next/dynamic', async () => import('next/dist/api/app-dynamic'))

afterEach(cleanup)

const SOURCE = 'const a = 1\n\nconsole.log(a)'

/** The sample's rows, each a line number and its text, the empty line kept */
const SOURCE_ROWS = ['1const a = 1', '2\n', '3console.log(a)']

/** The rows of the code block, each a line number and its text */
const rows = (container: HTMLElement) =>
  [...container.querySelectorAll('pre > .table-row')].map((row) => row.textContent)

/**
 * The lazy entry, loaded fresh, with the highlighter's module arriving as `highlighter` says, like
 * its chunk over the network. Fresh, because a module loaded once stays loaded for the file.
 */
async function loadCode(highlighter: (importOriginal: () => Promise<unknown>) => Promise<unknown>) {
  vi.resetModules()
  vi.doMock('./Code.client', highlighter)
  return (await import('./Code.lazy.client')).Code
}

describe('Code, loaded on demand (#2038)', () => {
  it('holds the code, its line numbers and the copy button while the highlighter loads, then highlights it in the same rows', async () => {
    let release: () => void = () => {}
    const arrived = new Promise<void>((resolve) => {
      release = resolve
    })
    const Code = await loadCode(async (importOriginal) => {
      await arrived
      return importOriginal()
    })
    const { container } = render(<Code code={SOURCE} language="js" />)

    // The placeholder: the same three rows, the empty one kept, and the copy button already there
    expect(rows(container)).toEqual(SOURCE_ROWS)
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy()
    expect(container.querySelector('.token')).toBeNull()

    await act(async () => release())

    // Highlighted: tokens now, and the same rows with the same text, so nothing moves
    expect(await screen.findByText('console')).toBeTruthy()
    expect(container.querySelector('.token')).not.toBeNull()
    expect(rows(container)).toEqual(SOURCE_ROWS)
    expect(screen.getAllByRole('button', { name: 'Copy' })).toHaveLength(1)
  })

  it('keeps the plain code and the copy button when the highlighter fails to load, instead of failing the page', async () => {
    // The chunk never arrives: a dropped request on a phone, or a chunk a deploy removed
    const Code = await loadCode(async () => {
      throw new Error('Loading chunk failed')
    })
    // React logs the error a boundary catches
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const { container } = render(<Code code={SOURCE} language="js" />)
    await act(async () => {})

    expect(rows(container)).toEqual(SOURCE_ROWS)
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy()
    expect(container.querySelector('.token')).toBeNull()
  })

  it('draws nothing for an empty block, so a page never waits on the highlighter for it', async () => {
    const Code = await loadCode((importOriginal) => importOriginal())
    const { container } = render(<Code code="" />)
    expect(container.innerHTML).toBe('')
  })
})
