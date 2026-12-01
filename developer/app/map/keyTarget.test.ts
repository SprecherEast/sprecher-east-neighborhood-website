// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import { controlOwnsKey } from './keyTarget'

function make(html: string): HTMLElement {
  document.body.innerHTML = html
  return document.body.firstElementChild as HTMLElement
}

describe('controlOwnsKey', () => {
  it('leaves Enter, Space and the arrow keys to a focused button, tab, switch or separator', () => {
    for (const html of [
      '<button>Close</button>',
      '<div role="tab">Overview</div>',
      '<button role="switch" aria-checked="false">x</button>',
      '<div role="separator" tabindex="0"></div>',
      '<a href="/x">x</a>',
    ]) {
      const el = make(html)
      for (const key of ['Enter', ' ', 'ArrowLeft', 'ArrowDown']) {
        expect(controlOwnsKey(el, key), `${html} ${key}`).toBe(true)
      }
    }
  })

  it('leaves the letter shortcuts working while a control has the focus', () => {
    const el = make('<button>Close</button>')
    for (const key of ['f', '/', '?', 'Escape', 't']) expect(controlOwnsKey(el, key)).toBe(false)
  })

  it('does not own a key on the map itself, the page body or nothing', () => {
    expect(controlOwnsKey(make('<canvas></canvas>'), 'Enter')).toBe(false)
    expect(controlOwnsKey(document.body, 'Enter')).toBe(false)
    expect(controlOwnsKey(null, 'Enter')).toBe(false)
  })

  it('sees a control through an icon inside it', () => {
    const el = make('<button><svg></svg></button>')
    expect(controlOwnsKey(el.firstElementChild, 'Enter')).toBe(true)
  })
})
