import { describe, expect, it } from 'vitest'

// The framework-free entry is what a use case may import (L3, #1837). Lint holds the adapters'
// folder, not what this file re-exports, so this pins its exports: an adapter added here would
// reach the core through a path lint allows. A new adapter goes in `./next` instead.
describe('the framework-free entry of Platform services', () => {
  it('exports only the helpers a use case relies on', async () => {
    const entry = await import('./index')
    expect(Object.keys(entry).sort()).toEqual(['logServerFailure', 'runAction', 'runUseCase'])
  })
})
