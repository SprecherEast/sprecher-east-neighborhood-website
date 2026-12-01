import { describe, expect, it } from 'vitest'

import { drawLabels } from './labels2d'
import type { Look } from './paint2d'
import type { ViewNode } from './view'

describe('domain names on Expand all', () => {
  it('stay clear of the root, so none reads as the root’s title', () => {
    const k = 0.35
    const at: Record<string, { x: number; y: number }> = {}
    let px = 10
    const ctx = {
      canvas: { width: 800, height: 800, clientWidth: 800 },
      getTransform: () => ({ a: k, d: k, e: 400, f: 400 }),
      set font(f: string) {
        px = parseFloat(f.split(' ')[1])
      },
      measureText: (t: string) => ({ width: t.length * px * 0.55 }),
      fillText: (t: string, x: number, y: number) => (at[t] = { x, y }),
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
      fill() {},
      roundRect() {},
      save() {},
      restore() {},
      translate() {},
      rotate() {},
    } as unknown as CanvasRenderingContext2D
    const n = (id: string, label: string, level: ViewNode['level'], x: number, y: number) =>
      ({
        id,
        label,
        level,
        part: -1,
        cluster: '',
        module: id,
        group: id,
        kind: 'area',
        tone: 0,
        size: 0,
        collapsed: false,
        radius: level === 'root' ? 18 : 13,
        x,
        y,
      }) as ViewNode
    const look = {
      palette: { font: 'P', muted: '#999999', foreground: '#ffffff', background: '#000000' },
      areas: ['#336699'],
      focus: null,
      selected: null,
      room: () => ({ x: 0, y: 0, w: 800, h: 800 }),
    } as unknown as Look
    drawLabels(
      ctx,
      [
        n('root', 'Sprecher East', 'root', 0, 0),
        n('m:tools', 'Libraries and jobs', 'module', -185, -40),
        n('m:site', 'Site features', 'module', 0, -190),
      ],
      k,
      look,
    )
    expect(at['Libraries and jobs']).toBeTruthy()
    for (const name of ['Libraries and jobs', 'Site features']) {
      const p = at[name]
      if (!p) continue
      // in screen pixels: the name's middle keeps the root's radius and two names' height from the root's middle
      expect(Math.hypot(p.x, p.y) * k, name).toBeGreaterThan(18 * k + 2 * 14 * 1.7)
    }
  })
})
