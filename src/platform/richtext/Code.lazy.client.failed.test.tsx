// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

// The App Router's `next/dynamic`, as in `Code.lazy.client.test.tsx`
vi.mock('next/dynamic', async () => import('next/dist/api/app-dynamic'))

// The highlighter's chunk never arrives: a dropped request on a phone, or a chunk a deploy removed
// during a move between pages. Its own file, because a module loaded once stays loaded for a file.
vi.mock('./Code.client', async () => {
  throw new Error('Loading chunk failed')
})

import { Code } from './Code.lazy.client'

afterEach(cleanup)

/** The rows of the code block, each a line number and its text */
const rows = (container: HTMLElement) => [...container.querySelectorAll('pre > .table-row')]

describe('Code, when the highlighter fails to load (#2038)', () => {
  it('keeps the plain code and the copy button instead of failing the page', async () => {
    // React logs the error a boundary catches
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { container } = render(<Code code={'const a = 1\n\nconsole.log(a)'} language="js" />)
    await act(async () => {})

    expect(rows(container).map((row) => row.textContent)).toEqual([
      '1const a = 1',
      '2\n',
      '3console.log(a)',
    ])
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy()
    expect(container.querySelector('.token')).toBeNull()
    logged.mockRestore()
  })
})
