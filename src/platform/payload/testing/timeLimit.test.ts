import { expect, it } from 'vitest'

it("leaves a unit test Vitest's 5-second limit, so a slow one still shows", ({ task }) => {
  expect(task.timeout).toBe(5_000)
})
