// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const refresh = vi.fn()
const payloadListener = vi.fn((_props: { refresh: () => void; serverURL: string }) => null)

vi.mock('@payloadcms/live-preview-react', () => ({
  RefreshRouteOnSave: (props: { refresh: () => void; serverURL: string }) => payloadListener(props),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
vi.mock('@/platform/lib/getURL', () => ({ getClientSideURL: () => 'https://site.test' }))

import { LivePreviewListener } from './LivePreviewListener.client'

afterEach(cleanup)

describe('LivePreviewListener', () => {
  it("hands Payload's listener the site's address and the router's refresh", () => {
    render(<LivePreviewListener />)

    expect(payloadListener).toHaveBeenCalledTimes(1)
    const props = payloadListener.mock.calls[0][0]
    expect(props.serverURL).toBe('https://site.test')
    expect(props.refresh).toBe(refresh)
  })
})
