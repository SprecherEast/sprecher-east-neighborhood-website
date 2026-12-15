// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

// The App Router's `next/dynamic` (Next aliases it there), so the lazy entry suspends as it does on a
// page, rather than through the Pages Router's loader that plain `next/dynamic` resolves to here
vi.mock('next/dynamic', async () => import('next/dist/api/app-dynamic'))

// The highlighter's module arrives only when the test lets it, like a chunk over a slow network
let release: () => void = () => {}
const arrived = new Promise<void>((resolve) => {
  release = resolve
})
vi.mock('./Code.client', async (importOriginal) => {
  await arrived
  return importOriginal()
})

import { Code } from './Code.lazy.client'

afterEach(cleanup)

const SOURCE = 'const a = 1\n\nconsole.log(a)'

/** The rows of the code block, each a line number and its text */
const rows = (container: HTMLElement) => [...container.querySelectorAll('pre > .table-row')]

describe('Code, loaded on demand (#2038)', () => {
  it('holds the code, its line numbers and the copy button while the highlighter loads, then highlights it in the same rows', async () => {
    const { container } = render(<Code code={SOURCE} language="js" />)

    // The placeholder: the same three rows, the empty one kept, and the copy button already there
    expect(rows(container).map((row) => row.textContent)).toEqual([
      '1const a = 1',
      '2\n',
      '3console.log(a)',
    ])
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy()
    expect(container.querySelector('.token')).toBeNull()

    await act(async () => release())

    // Highlighted: tokens now, and the same rows with the same text, so nothing moves
    expect(await screen.findByText('console')).toBeTruthy()
    expect(container.querySelector('.token')).not.toBeNull()
    expect(rows(container).map((row) => row.textContent)).toEqual([
      '1const a = 1',
      '2\n',
      '3console.log(a)',
    ])
    expect(screen.getAllByRole('button', { name: 'Copy' })).toHaveLength(1)
  })

  it('draws nothing for an empty block, so a page never waits on the highlighter for it', () => {
    const { container } = render(<Code code="" />)
    expect(container.innerHTML).toBe('')
  })
})
