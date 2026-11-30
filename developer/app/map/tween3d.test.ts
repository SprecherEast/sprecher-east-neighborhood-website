import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

import type * as TweenModule from '@tweenjs/tween.js'

// The tween library as the 3D graph library resolves it, not as the rest of the tree does (`package.json`
// overrides it for `three-render-objects` only).
const fromHere = createRequire(import.meta.url)
const fromThree = createRequire(fromHere.resolve('three-render-objects'))
const tween = fromThree('@tweenjs/tween.js') as typeof TweenModule

describe('the 3D camera’s tweens', () => {
  it('lets a second camera move cancel one still flying, as two overlapping fits do', () => {
    // what three-render-objects' `cameraPosition` does: each move cancels the last with `Tween.remove()`
    const group = new tween.Group()
    const state: { pos?: InstanceType<typeof tween.Tween> } = {}
    const move = (to: number, now: number) => {
      if (state.pos) {
        const last = state.pos
        state.pos = undefined
        // the types installed are those of the older release the rest of the tree resolves
        ;(last as unknown as { remove: () => void }).remove()
      }
      const camera = { z: 0 }
      state.pos = new tween.Tween(camera).to({ z: to }, 600).start(now)
      group.add(state.pos)
      return camera
    }
    const first = move(100, 0)
    const flying = state.pos
    group.update(200)
    const second = move(300, 200)
    group.update(1000)
    expect(group.getAll()).not.toContain(flying)
    expect(first.z).toBeLessThan(100)
    expect(second.z).toBe(300)
  })
})
