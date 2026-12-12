import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const css = fs.readFileSync(path.resolve(__dirname, 'map.css'), 'utf8')

describe('the glass of the map’s panels, to the agreed spec', () => {
  const rule = css.slice(css.indexOf('.map-root [data-map-overlay]:not([data-map-bare])'))

  it('is the panel colour at 0.82, blurred 16 px and saturated 140%, with a hairline and radius 16', () => {
    expect(rule).toContain('82%')
    expect(rule).toContain('blur(16px)')
    expect(rule).toContain('saturate(140%)')
    expect(rule).toContain('border-width: 1px')
    expect(rule).toContain('border-radius: 16px')
  })

  it('has the deep shadow and the 1 px inner top highlight', () => {
    expect(rule).toContain('0 18px 50px')
    expect(rule).toContain('inset 0 1px 0')
  })

  it('slides the details in from 440 px over 0.45 s while it fades over 0.3 s', () => {
    expect(css).toContain('translateX(440px)')
    expect(css).toContain('cubic-bezier(0.2, 0.9, 0.2, 1)')
    expect(css).toContain('0.45s')
    expect(css).toContain('0.3s')
  })

  it('rises the toast 20 px over 0.35 s', () => {
    expect(css).toContain('translateY(20px)')
    expect(css).toContain('0.35s')
  })
})
