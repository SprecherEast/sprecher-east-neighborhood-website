import { mixColours } from './palette'

/** Pixels across a cached sphere; it is drawn scaled, so one picture serves every size. */
const SPRITE_SIZE = 64

const sprites = new Map<string, HTMLCanvasElement | null>()

/**
 * A shaded sphere, drawn once per colour and highlight and then copied, so a frame makes no gradient per
 * part. Null where no canvas is available; the caller then draws a gradient itself.
 */
export function sphereSprite(colour: string, highlight: string): HTMLCanvasElement | null {
  const key = `${colour}|${highlight}`
  const known = sprites.get(key)
  if (known !== undefined) return known
  const canvas = document.createElement('canvas')
  canvas.width = SPRITE_SIZE
  canvas.height = SPRITE_SIZE
  const ctx = canvas.getContext('2d')
  let made: HTMLCanvasElement | null = null
  if (ctx) {
    const r = SPRITE_SIZE / 2
    const gradient = ctx.createRadialGradient(r - r * 0.35, r - r * 0.35, r * 0.1, r, r, r)
    gradient.addColorStop(0, mixColours(colour, highlight, 0.55))
    gradient.addColorStop(1, colour)
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(r, r, r, 0, Math.PI * 2)
    ctx.fill()
    made = canvas
  }
  sprites.set(key, made)
  return made
}
