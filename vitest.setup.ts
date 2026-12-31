import { expect, vi } from 'vitest'

// A test that starts a real database (`*.payload.test.ts(x)`) gets one longer limit, for its tests
// and its hooks alike; every other test keeps Vitest's defaults, so a slow one still shows (#2183).
// The slowest such test took 3 seconds on a CI runner, and one passed 5 on a slower one; 60 seconds
// is the limit these files already set by hand. A test or hook that needs more says so itself.
if (/\.payload\.test\.tsx?$/.test(expect.getState().testPath ?? '')) {
  vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })
}

// jsdom doesn't scroll, so it has no scrollIntoView; components call it to bring a message into view.
if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {}
}
