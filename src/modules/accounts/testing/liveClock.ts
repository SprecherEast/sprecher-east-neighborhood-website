import { expect, vi } from 'vitest'

/**
 * Checks that a composition root handed a use case the server's own clock, read anew at each call
 * (#1904): it answers the system time, and after the time moves on, the later time. A clock that
 * kept the first reading would let a check made late in a request pass on an early time. Needs
 * fake timers on `Date`.
 */
export function expectLiveClock(clock: unknown): void {
  expect(clock).toBeTypeOf('function')
  const read = clock as () => Date
  const first = read()
  expect(first).toEqual(new Date())
  vi.setSystemTime(first.getTime() + 60_000)
  expect(read().getTime()).toBe(first.getTime() + 60_000)
}
