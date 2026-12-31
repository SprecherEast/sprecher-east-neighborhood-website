// @vitest-environment jsdom
// What a preview may do to the page around it (#1533): nothing.
import { act, cleanup, render, screen } from '@testing-library/react'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { readShowcase } from '../shell/showcaseIndex'
import { pagesOf } from '../shell/showcasePages'
import { exampleStem } from './exampleStem'
import { comeNear, holdPreviews } from './nearScreen.testkit'
import Page from './page'
import { previewOf } from './Preview'
import { EXAMPLES_LOADERS } from './showcaseRegistry'
import { WhenNear } from './WhenNear.client'

vi.mock(
  'next/link',
  async () => (await import('@/platform/ui/testing/nextLinkDouble')).nextLinkDouble,
)

beforeEach(holdPreviews)
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const Throws = (): never => {
  throw new Error('boom')
}
const BADGES = 'src/platform/ui/Badge.examples'

describe('a preview', () => {
  it('is drawn only once it comes near the screen', async () => {
    const { container } = render(
      await previewOf({ file: `${BADGES}.tsx`, name: 'Default', kind: 'server' }),
    )
    expect(container.textContent).toBe('')
    await comeNear()
    expect(container.textContent).toBe('Parks')
  })

  it('draws a client example from the browser', async () => {
    render(await previewOf({ file: `${BADGES}.client.tsx`, name: 'Pressable', kind: 'client' }))
    await comeNear()
    expect(await screen.findByText(/What this means/)).toBeTruthy()
  })

  it('takes no focus, press or reading: it is inert', async () => {
    const { container } = render(
      await previewOf({ file: `${BADGES}.tsx`, name: 'Default', kind: 'server' }),
    )
    expect(container.firstElementChild?.hasAttribute('inert')).toBe(true)
  })

  it('that throws leaves a line in its place, and the rest of the page stays', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <>
        <p>The rest of the page</p>
        <WhenNear fallback="This example did not load.">
          <Throws />
        </WhenNear>
      </>,
    )
    await comeNear()
    expect(screen.getByText('This example did not load.')).toBeTruthy()
    expect(screen.getByText('The rest of the page')).toBeTruthy()
  })

  it('whose client file has no such example says so too', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(await previewOf({ file: `${BADGES}.client.tsx`, name: 'Missing', kind: 'client' }))
    await comeNear()
    expect(await screen.findByText('This example did not load.')).toBeTruthy()
  })

  it.each(['server', 'client'] as const)(
    'whose %s example is not there says so instead of failing the page',
    async (kind) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const end = kind === 'client' ? '.client.tsx' : '.tsx'
      render(await previewOf({ file: `src/platform/ui/Nothing.examples${end}`, name: 'X', kind }))
      await comeNear()
      expect(await screen.findByText('This example did not load.')).toBeTruthy()
    },
  )
})

describe('the code of the client examples', () => {
  // The bundler gives a page all the client examples once a server file it imports loads one
  it('is with a component page and not with the landing page', () => {
    const files = readdirSync('developer/app', { recursive: true, encoding: 'utf8' }).filter(
      (file) => file.endsWith('.tsx') && !/\.(test|client)\.tsx$/.test(file),
    )
    const having = (text: string) =>
      files.filter((file) => readFileSync(`developer/app/${file}`, 'utf8').includes(text))
    expect(having('.examples.client.tsx`')).toEqual(['showcase/pageExample.tsx'])
    expect(having("/pageExample'")).toEqual(['showcase/[slug]/page.tsx'])
  })
})

describe('the examples files a preview loads', () => {
  it('are the ones the generated import map names', () => {
    for (const file of Object.keys(EXAMPLES_LOADERS)) {
      const end = file.endsWith('.client.tsx') ? '.examples.client.tsx' : '.examples.tsx'
      expect(`src/platform/${exampleStem(file)}${end}`).toBe(file)
      expect(existsSync(file), file).toBe(true)
    }
  })
})

describe('all the previews together', () => {
  it('open nothing over the page, move no focus, and give no id twice', async () => {
    const errors = vi.spyOn(console, 'error')
    const { container } = render(await Page())
    await comeNear()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100))
    })

    const drawn = container.querySelectorAll('[data-preview]')
    const expected = readShowcase(process.cwd())
      .flatMap(pagesOf)
      .filter(({ shown }) => shown.length > 0)
    expect(drawn).toHaveLength(expected.length)
    expect(container.textContent).not.toContain('This example did not load.')
    // An overlay that starts open is drawn at the end of the body and locks the page behind it
    expect([...document.body.children]).toEqual([container])
    expect(document.body.style.overflow).toBe('')
    expect(document.activeElement).toBe(document.body)

    const ids = [...document.querySelectorAll('[id]')].map((element) => element.id)
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([])
    expect(errors).not.toHaveBeenCalled()
  })
})
