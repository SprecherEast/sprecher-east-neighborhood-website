import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

import { FIXTURE_GRAPH } from './fixture'

import { NODE_TOKENS } from './style'
import { SystemMap } from './SystemMap.client'

const THEME: Record<string, string> = {
  '--background': '#101418',
  '--foreground': '#eeeeee',
  '--muted-foreground': '#999999',
  '--border': '#333333',
  '--card': '#1a1f24',
  '--primary': '#42755e',
  '--warning': '#d9a400',
  '--font-sans': 'Poppins',
  ...Object.fromEntries(NODE_TOKENS.map((t) => [`--${t}`, '#336699'])),
}

/** A canvas context that accepts every call: jsdom draws nothing, and the test looks at the page around it. */
const context = new Proxy({} as Record<string, unknown>, {
  get: (target, key) =>
    key in target
      ? target[key as string]
      : key === 'measureText'
        ? () => ({ width: 40 })
        : key === 'createRadialGradient'
          ? () => ({ addColorStop: () => undefined })
          : () => undefined,
  set: (target, key, value) => ((target[key as string] = value), true),
})

/** Gives the page what jsdom lacks (a canvas, observers, media queries, the theme's colours), for each test. */
export function installMapEnvironment() {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
        unobserve() {}
      },
    )
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('min-width'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }))
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D,
    )
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      getPropertyValue: (name: string) => THEME[name] ?? '',
    } as CSSStyleDeclaration)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 1280,
      height: 800,
      left: 0,
      top: 0,
      right: 1280,
      bottom: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })
  })
  afterEach(() => {
    cleanup()
    window.localStorage.clear()
  })
}

export const show = () =>
  render(
    <SystemMap
      graph={FIXTURE_GRAPH}
      builtAt="2026-01-01"
      rebuildCommand="npm run developer:build"
    />,
  )
