import type { Shape } from './style'

/** Traces a shape of "radius" r centred on (x, y) as the current path. */
export function shapePath(
  ctx: CanvasRenderingContext2D,
  shape: Shape,
  x: number,
  y: number,
  r: number,
) {
  ctx.beginPath()
  const polygon = (sides: number, offset: number, scale = 1) => {
    for (let i = 0; i < sides; i++) {
      const angle = offset + (i / sides) * Math.PI * 2
      const px = x + Math.cos(angle) * r * scale
      const py = y + Math.sin(angle) * r * scale
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
  }
  switch (shape) {
    case 'square':
      ctx.roundRect(x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76, r * 0.38)
      break
    case 'tile':
      ctx.roundRect(x - r * 0.82, y - r * 0.82, r * 1.64, r * 1.64, r * 0.12)
      break
    case 'hexagon':
      polygon(6, 0, 1.05)
      break
    case 'octagon':
      polygon(8, Math.PI / 8, 1.05)
      break
    case 'diamond':
      polygon(4, -Math.PI / 2, 1.2)
      break
    case 'triangle':
      // the centre of a triangle sits low, so it is moved up a little to look centred
      ctx.moveTo(x, y - r * 1.15)
      ctx.lineTo(x + r * 1.05, y + r * 0.72)
      ctx.lineTo(x - r * 1.05, y + r * 0.72)
      ctx.closePath()
      break
    default:
      ctx.arc(x, y, r, 0, Math.PI * 2)
  }
}
