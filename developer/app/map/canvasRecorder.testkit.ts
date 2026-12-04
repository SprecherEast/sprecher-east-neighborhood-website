/** One call the drawing made, with the canvas state it was made in. */
export type Op = {
  name: string
  args: unknown[]
  fillStyle: unknown
  strokeStyle: unknown
  lineWidth: number
  lineDash: number[]
  lineDashOffset: number
  globalAlpha: number
  font: string
}

/** A canvas that records every call and the state it was made in, for the drawing's tests. */
export function recorder(measure: (text: string) => number = (t) => t.length * 6) {
  const ops: Op[] = []
  const state = {
    fillStyle: '' as unknown,
    strokeStyle: '' as unknown,
    lineWidth: 1,
    lineDash: [] as number[],
    lineDashOffset: 0,
    globalAlpha: 1,
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    lineJoin: 'miter',
  }
  const gradients: { args: number[]; stops: [number, string][] }[] = []
  const target: Record<string, unknown> = {
    ops,
    gradients,
    setLineDash: (d: number[]) => {
      state.lineDash = d
    },
    measureText: (t: string) => ({ width: measure(t) }),
    createRadialGradient: (...args: number[]) => {
      const g = { args, stops: [] as [number, string][] }
      gradients.push(g)
      return { addColorStop: (at: number, c: string) => g.stops.push([at, c]) }
    },
  }
  return new Proxy(target, {
    get: (t, key: string) => {
      if (key in t) return t[key]
      if (key in state) return state[key as keyof typeof state]
      return (...args: unknown[]) => {
        ops.push({ name: key, args, ...snapshot(state) })
      }
    },
    set: (_t, key: string, value) => {
      ;(state as Record<string, unknown>)[key] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D & { ops: Op[]; gradients: typeof gradients }
}

const snapshot = (s: {
  fillStyle: unknown
  strokeStyle: unknown
  lineWidth: number
  lineDash: number[]
  lineDashOffset: number
  globalAlpha: number
  font: string
}) => ({
  fillStyle: s.fillStyle,
  strokeStyle: s.strokeStyle,
  lineWidth: s.lineWidth,
  lineDash: s.lineDash,
  lineDashOffset: s.lineDashOffset,
  globalAlpha: s.globalAlpha,
  font: s.font,
})
