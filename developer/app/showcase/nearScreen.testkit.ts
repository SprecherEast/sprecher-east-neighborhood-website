import { act } from '@testing-library/react'
import { vi } from 'vitest'

let waiting: (() => void)[] = []

/** jsdom has no `IntersectionObserver`: this one waits until `comeNear` says the previews are near the screen. */
export function holdPreviews() {
  waiting = []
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
}

/** Scrolls every preview near the screen, so each one is drawn. */
export const comeNear = () => act(async () => waiting.forEach((see) => see()))
