import { mixColours, withAlpha } from './palette'
import { shapePath } from './shapes'
import type { Shape } from './style'

/** The radius a sprite's shape is drawn at; the picture is copied scaled, so one serves every size. */
export const SPRITE_RADIUS = 40
/** Room around the shape for its shadow, as a share of the radius */
const PAD = 0.6
const SIDE = Math.ceil(SPRITE_RADIUS * (2 + PAD * 2))

const cache = new Map<string, HTMLCanvasElement | null>()

function made(key: string, draw: (ctx: CanvasRenderingContext2D) => void) {
  const known = cache.get(key)
  if (known !== undefined) return known
  const canvas = document.createElement('canvas')
  canvas.width = SIDE
  canvas.height = SIDE
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx)
  const out = ctx ? canvas : null
  cache.set(key, out)
  return out
}

export type Lighting = {
  /** The light the shapes are lit with (a theme colour) */
  highlight: string
  /** The page colour, which the rim of each shape falls toward */
  background: string
  /** The shadow under each shape */
  shadow: string
}

/**
 * A shape in a colour, shaded as if lit from the upper left: a light highlight falling to the full colour and a
 * slightly deeper rim, with a small specular spot and a soft shadow beneath. Drawn once per shape, colour and
 * lighting, then copied; null where no canvas is available.
 */
export function shadedSprite(shape: Shape, colour: string, light: Lighting) {
  return made(`s|${shape}|${colour}|${light.highlight}|${light.background}`, (ctx) => {
    const c = SIDE / 2
    const r = SPRITE_RADIUS
    ctx.save()
    ctx.shadowColor = light.shadow
    ctx.shadowBlur = r * 0.45
    ctx.shadowOffsetY = r * 0.14
    shapePath(ctx, shape, c, c, r)
    ctx.fillStyle = colour
    ctx.fill()
    ctx.restore()
    const body = ctx.createRadialGradient(c - r * 0.38, c - r * 0.42, r * 0.05, c, c, r * 1.15)
    body.addColorStop(0, mixColours(colour, light.highlight, 0.62))
    body.addColorStop(0.45, colour)
    body.addColorStop(1, mixColours(colour, light.background, 0.28))
    shapePath(ctx, shape, c, c, r)
    ctx.fillStyle = body
    ctx.fill()
    // a fine inner edge of light, so neighbouring shapes of one colour stay apart
    ctx.strokeStyle = withAlpha(light.highlight, 0.22)
    ctx.lineWidth = r * 0.05
    shapePath(ctx, shape, c, c, r * 0.97)
    ctx.stroke()
    const spot = ctx.createRadialGradient(
      c - r * 0.36,
      c - r * 0.4,
      0,
      c - r * 0.36,
      c - r * 0.4,
      r * 0.38,
    )
    spot.addColorStop(0, withAlpha(light.highlight, 0.55))
    spot.addColorStop(1, withAlpha(light.highlight, 0))
    ctx.save()
    shapePath(ctx, shape, c, c, r)
    ctx.clip()
    ctx.fillStyle = spot
    ctx.fillRect(0, 0, SIDE, SIDE)
    ctx.restore()
  })
}

/** A soft round glow in a colour, strongest in the middle and fading to nothing at the edge. */
export function glowSprite(colour: string) {
  return made(`g|${colour}`, (ctx) => {
    const c = SIDE / 2
    const glow = ctx.createRadialGradient(c, c, 0, c, c, c)
    glow.addColorStop(0, withAlpha(colour, 0.55))
    glow.addColorStop(0.35, withAlpha(colour, 0.22))
    glow.addColorStop(1, withAlpha(colour, 0))
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, SIDE, SIDE)
  })
}

/** Draws a sprite made by this file centred on (x, y), with its shape at radius `r`. */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  x: number,
  y: number,
  r: number,
) {
  const half = (SIDE / 2) * (r / SPRITE_RADIUS)
  ctx.drawImage(sprite, x - half, y - half, half * 2, half * 2)
}

/** Draws the glow sprite so that it reaches `reach` pixels from (x, y). */
export function drawGlow(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  x: number,
  y: number,
  reach: number,
) {
  ctx.drawImage(sprite, x - reach, y - reach, reach * 2, reach * 2)
}
