import { expect, it } from 'vitest'

// The rule in `vitest.setup.ts` (#2183). It goes by the file's name, so no database is started here.
it('gives a database test file the longer limit without it asking', ({ task }) => {
  expect(task.timeout).toBe(60_000)
})
