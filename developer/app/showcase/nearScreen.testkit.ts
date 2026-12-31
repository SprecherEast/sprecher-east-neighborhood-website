import { act } from '@testing-library/react'
import { vi } from 'vitest'

let waiting: (() => void)[] = []
let resized: (() => void)[] = []

/**
 * jsdom has no `IntersectionObserver` or `ResizeObserver`. The first waits until `comeNear` says the previews are near the screen;
 * the second until `changeSize`.
 */
export function holdPreviews() {
  waiting = []
  resized = []
  // jsdom has no layout, so no text has a place
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private seen: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() {
        waiting.push(() => this.seen([{ isIntersecting: true }]))
      }
      disconnect() {}
    },
  )
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private changed: () => void) {}
      observe() {
        resized.push(this.changed)
      }
      disconnect() {}
    },
  )
}

/** Tells what a preview has drawn that its size changed. */
export const changeSize = () => resized.forEach((changed) => changed())

/** Scrolls every preview near the screen, so each one is drawn. */
export const comeNear = () => act(async () => waiting.forEach((see) => see()))

/** The thing a test looks for, or a failure where there is none. */
export function found<T>(thing: T | null | undefined): T {
  if (thing === null || thing === undefined) throw new Error('Not found')
  return thing
}
