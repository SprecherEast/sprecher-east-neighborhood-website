import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

// The tween library as the 3D graph library resolves it, not as the rest of the tree does (`package.json`
// overrides it for `three-render-objects` only).
const fromHere = createRequire(import.meta.url)
const fromThree = createRequire(fromHere.resolve('three-render-objects'))
/** What the test uses of the tween library, as the 3D library calls it. */
type Tween = {
  to(target: object, ms: number): Tween
  start(at: number): Tween
  remove(): void
}
type TweenLibrary = {
  Group: new () => { add(t: Tween): void; update(at: number): void; getAll(): Tween[] }
  Tween: new (target: object) => Tween
}
const tween = fromThree('@tweenjs/tween.js') as TweenLibrary

describe('the 3D camera’s tweens', () => {
  it('lets a second camera move cancel one still flying, as two overlapping fits do', () => {
    // what three-render-objects' `cameraPosition` does: each move cancels the last with `Tween.remove()`
    const group = new tween.Group()
    const state: { pos?: Tween } = {}
    const move = (to: number, now: number) => {
      if (state.pos) {
        const last = state.pos
        state.pos = undefined
        last.remove()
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
