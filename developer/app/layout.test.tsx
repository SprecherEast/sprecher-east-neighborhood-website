import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { NOT_INDEXED } from '@/platform/seo/notIndexed'

import RootLayout, { metadata } from './layout'

vi.mock('next/font/local', () => ({ default: () => ({ variable: 'font-poppins' }) }))
vi.mock('next/navigation', () => ({
  useSelectedLayoutSegment: () => null,
  usePathname: () => '/',
}))
// Next.js writes this script into the page itself; outside its build it draws nothing
vi.mock('next/script', () => ({
  default: ({ id, dangerouslySetInnerHTML }: React.ComponentProps<'script'>) => (
    <script id={id} dangerouslySetInnerHTML={dangerouslySetInnerHTML} />
  ),
}))

describe('the developer pages layout', () => {
  it('keeps every page out of search results (the host sends the header too)', () => {
    expect(metadata.robots).toEqual(NOT_INDEXED)
  })

  it('is unofficial: the title says it is a developer page, not the neighborhood site', () => {
    expect(metadata.title).toMatchObject({ default: expect.stringMatching(/developer/i) })
  })

  describe('the shell around every page', () => {
    const html = renderToStaticMarkup(<RootLayout>The page</RootLayout>)

    it('sets the theme in the head, before anything is painted', () => {
      const script = html.indexOf('data-theme')
      expect(script).toBeGreaterThan(-1)
      expect(script).toBeLessThan(html.indexOf('</head>'))
    })

    it('starts with a skip link to the main content, then the header', () => {
      const [skip, header, main] = ['href="#main-content"', '<header', '<main id="main-content"']
      expect(html).toContain(skip)
      expect(html.indexOf(skip)).toBeLessThan(html.indexOf(header))
      expect(html.indexOf(header)).toBeLessThan(html.indexOf(main))
    })
  })
})
