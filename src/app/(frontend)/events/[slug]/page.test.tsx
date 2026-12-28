// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { documentHref } from '@/platform/lib/documentHref'

const mockEvent = vi.hoisted(() => ({
  id: 1,
  slug: 'leaf-raking',
  title: 'Leaf raking',
  image: null as null | Record<string, unknown>,
  date: '2026-11-07T00:00:00.000Z',
  cancelled: false,
  registrationUrl: 'https://example.com/register' as string | null,
  draft: false,
}))
const mocks = vi.hoisted(() => ({ redirects: vi.fn(), missing: false }))

// The modules are replaced: this tests the page's wiring, not events or the renderer
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: mockEvent.draft }) }))
// The listener talks to Payload's admin and the Next router, which a page test has no use for
vi.mock('@/platform/payload/site/LivePreviewListener.client', () => ({
  LivePreviewListener: () => <div data-testid="live-preview" />,
}))
vi.mock('@/modules/events/server', () => ({
  eventHref: (slug: string) => documentHref('events', slug),
  eventByline: () => [{ label: 'When', value: 'Sat, Nov 7' }],
  eventHeaderProps: () => ({ title: 'Leaf raking' }),
  EventLocation: () => null,
  eventJsonLd: () => ({}),
  findUpcomingEvents: async () => [],
  getEventBySlug: async () => (mocks.missing ? null : mockEvent),
  listEventSlugs: async () => [],
  OfficialAgenda: () => null,
  SidebarEvents: () => null,
}))
vi.mock('../../redirects', () => ({
  PayloadRedirects: (props: unknown) => {
    mocks.redirects(props)
    return null
  },
}))
vi.mock('@/platform/richtext/RichText', () => ({ RichText: () => null }))
vi.mock('@/platform/seo/generateMeta', () => ({ generateMeta: async () => ({}) }))

import EventPage, { generateMetadata } from './page'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-05T18:00:00.000Z'))
  mockEvent.date = '2026-11-07T00:00:00.000Z'
  mockEvent.cancelled = false
  mockEvent.registrationUrl = 'https://example.com/register'
  mockEvent.image = null
  mockEvent.draft = false
  mocks.missing = false
  mocks.redirects.mockClear()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('/events/[slug] registration (#1012)', () => {
  const open = async () =>
    render(await EventPage({ params: Promise.resolve({ slug: 'leaf-raking' }) }))

  it('keeps the register button on an upcoming event, with no "passed" line', async () => {
    await open()

    expect(screen.getByRole('link', { name: /Register for This Event/ })).toBeTruthy()
    expect(screen.queryByText('This event has passed.')).toBeNull()
  })

  it('keeps the register button on an event dated today', async () => {
    mockEvent.date = '2026-11-05T00:00:00.000Z'
    await open()

    expect(screen.getByRole('link', { name: /Register for This Event/ })).toBeTruthy()
  })

  it('drops the register button from a past event and says it has passed', async () => {
    mockEvent.date = '2026-11-04T00:00:00.000Z'
    await open()

    expect(screen.queryByRole('link', { name: /Register/ })).toBeNull()
    expect(screen.getByText('This event has passed.')).toBeTruthy()
  })

  it('says a past event has passed even when it never had a register link', async () => {
    mockEvent.date = '2026-11-04T00:00:00.000Z'
    mockEvent.registrationUrl = null
    await open()

    expect(screen.getByText('This event has passed.')).toBeTruthy()
  })

  it('says only that a cancelled event is cancelled, past or not', async () => {
    mockEvent.date = '2026-11-04T00:00:00.000Z'
    mockEvent.cancelled = true
    await open()

    expect(screen.getByText('This event is cancelled.')).toBeTruthy()
    expect(screen.queryByText('This event has passed.')).toBeNull()
    expect(screen.queryByRole('link', { name: /Register/ })).toBeNull()
  })
})

describe('/events/[slug]', () => {
  it('ends its sidebar with a "More events" box whose button says the rest', async () => {
    render(await EventPage({ params: Promise.resolve({ slug: 'leaf-raking' }) }))

    expect(screen.getByRole('heading', { name: 'More events' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'View All Events' }).getAttribute('href')).toBe(
      '/events',
    )
    expect(screen.queryByText(/Stay in the Loop|find ways to connect/)).toBeNull()
  })

  it('draws the event’s when and where as the metadata bar in the article column (#1002)', async () => {
    render(await EventPage({ params: Promise.resolve({ slug: 'leaf-raking' }) }))

    expect(screen.getByText('When').closest('dl')?.closest('header')).toBeNull()
    expect(screen.getByText('When').nextElementSibling?.textContent).toBe('Sat, Nov 7')
  })

  it('gives the bar the width of what sits under it, the whole column, not the reading width (#1002)', async () => {
    render(await EventPage({ params: Promise.resolve({ slug: 'leaf-raking' }) }))

    const bar = screen.getByText('When').closest('dl')?.parentElement?.parentElement
    expect(bar?.className).not.toMatch(/max-w|mx-0/)
  })
})

describe('/events/[slug] date badge on the picture (#1829)', () => {
  const open = async () =>
    render(await EventPage({ params: Promise.resolve({ slug: 'leaf-raking' }) }))

  it('lays the card’s date badge over the event’s picture, as on its card', async () => {
    mockEvent.image = {
      id: 1,
      alt: 'Neighbors raking leaves',
      url: '/api/media/file/leaves.webp',
      width: 1670,
      height: 941,
      mimeType: 'image/webp',
      updatedAt: '2026-10-01T12:00:00.000Z',
      createdAt: '2026-10-01T12:00:00.000Z',
    }
    const { container } = await open()

    const figure = screen.getByRole('img', { name: 'Neighbors raking leaves' }).closest('figure')
    const badge = figure?.querySelector('[aria-hidden="true"]') as HTMLElement
    expect(badge.textContent).toBe('Nov7')
    expect(badge.className).toContain('absolute')
    expect(container.querySelectorAll('figure')).toHaveLength(1)
  })

  it('draws no badge on an event without a picture', async () => {
    const { container } = await open()

    expect(container.querySelector('figure')).toBeNull()
    expect(screen.queryByText('Nov')).toBeNull()
  })
})

describe('/events/[slug] live preview (#1864)', () => {
  const open = async () =>
    render(await EventPage({ params: Promise.resolve({ slug: 'leaf-raking' }) }))

  it('mounts the Live Preview listener only in draft mode', async () => {
    await open()
    expect(screen.queryByTestId('live-preview')).toBeNull()

    cleanup()
    mockEvent.draft = true
    await open()
    expect(screen.getByTestId('live-preview')).toBeTruthy()
  })
})

// The addresses the page names, pinned as they were before `documentHref` made them (#2067)
describe('/events/[slug] addresses', () => {
  const params = (slug: string) => ({ params: Promise.resolve({ slug }) })

  it.each([
    ['leaf-raking', '/events/leaf-raking'],
    ['caf%C3%A9-night', '/events/café-night'],
  ])(
    'looks up a redirect for %s at %s, when there is no event and when there is',
    async (slug, url) => {
      mocks.missing = true
      render(await EventPage(params(slug)))
      expect(mocks.redirects).toHaveBeenLastCalledWith({ url })

      cleanup()
      mocks.missing = false
      render(await EventPage(params(slug)))
      expect(mocks.redirects).toHaveBeenLastCalledWith({ disableNotFound: true, url })
    },
  )

  it('names the event’s page as its og:url', async () => {
    const meta = await generateMetadata(params('leaf-raking'))

    expect(meta.openGraph?.url).toBe('/events/leaf-raking')
  })
})
