import { clamp01, screenRadius, type Scene } from './scene'
import { mixColours, type Palette } from './palette'
import type { NodeStyle, Shape } from './style'
import { sphereSprite } from './sphereSprite'

const easeOutBack = (t: number) => {
  const c = 1.70158
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2)
}

/** Traces a shape of "radius" r centred on (x, y) as the current path. */
export function shapePath(
  ctx: CanvasRenderingContext2D,
  shape: Shape,
  x: number,
  y: number,
  r: number,
) {
  ctx.beginPath()
  const polygon = (sides: number, offset: number, scaleX = 1) => {
    for (let i = 0; i < sides; i++) {
      const angle = offset + (i / sides) * Math.PI * 2
      const px = x + Math.cos(angle) * r * scaleX
      const py = y + Math.sin(angle) * r * scaleX
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
  }
  switch (shape) {
    case 'square':
      ctx.roundRect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, r * 0.35)
      break
    case 'tile':
      ctx.roundRect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7, r * 0.1)
      break
    case 'hexagon':
      polygon(6, 0, 1.05)
      break
    case 'octagon':
      polygon(8, Math.PI / 8, 1.05)
      break
    case 'diamond':
      polygon(4, 0, 1.2)
      break
    case 'triangle':
      polygon(3, -Math.PI / 2, 1.15)
      break
    default:
      ctx.arc(x, y, r, 0, Math.PI * 2)
  }
}

export function drawNodes(ctx: CanvasRenderingContext2D, scene: Scene) {
  const {
    model,
    shown,
    points,
    camera,
    palette,
    styles,
    focus,
    selected,
    hovered,
    pinned,
    collapsed,
    matches,
    gapNodes,
    route,
    time,
    motion,
    born,
  } = scene
  const routeNodes = new Set(route?.nodes ?? [])
  const order: number[] = []
  for (let i = 0; i < model.nodes.length; i++) if (shown[i]) order.push(i)
  // bigger things first, so a small node is never hidden under a big one; the selected one last
  order.sort(
    (a, b) => styles.nodes[model.nodes[b].type].radius - styles.nodes[model.nodes[a].type].radius,
  )
  for (const i of order) {
    const node = model.nodes[i]
    const style = styles.nodes[node.type]
    const x = points.x[i] * camera.k + camera.tx
    const y = points.y[i] * camera.k + camera.ty
    const r = screenRadius(style, camera.k)
    if (x < -r * 3 || y < -r * 3 || x > scene.width + r * 3 || y > scene.height + r * 3) continue
    const bornAt = born.get(i)
    const age = motion && bornAt !== undefined ? clamp01((time - bornAt) / 0.45) : 1
    const grown = age < 1 ? r * Math.max(0.01, easeOutBack(age)) : r
    const colour = palette.tokens[style.token]
    ctx.globalAlpha = focus && !focus.has(i) && !matches.has(i) && !routeNodes.has(i) ? 0.22 : 1
    const big = node.type === 'site' || node.type === 'module'
    if (big && motion) {
      // a slow, gentle breathing halo
      const breathe = 1 + Math.sin(time * 1.1 + i) * 0.06
      ctx.globalAlpha *= 0.18
      ctx.fillStyle = colour
      ctx.beginPath()
      ctx.arc(x, y, grown * 1.7 * breathe, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = focus && !focus.has(i) ? 0.22 : 1
    } else if (big) {
      ctx.globalAlpha *= 0.15
      ctx.fillStyle = colour
      ctx.beginPath()
      ctx.arc(x, y, grown * 1.6, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = focus && !focus.has(i) ? 0.22 : 1
    }
    fillShape(ctx, style, colour, x, y, grown, collapsed.has(i), palette)
    if (pinned.has(i)) {
      ctx.strokeStyle = palette.foreground
      ctx.lineWidth = 1.5
      shapePath(ctx, style.shape, x, y, grown + 3)
      ctx.stroke()
    }
    if (gapNodes.has(i) && camera.k > 0.25) {
      ctx.strokeStyle = palette.warning
      ctx.lineWidth = 1.5
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.arc(x, y, grown + 5, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
    }
    if (matches.has(i) || routeNodes.has(i) || i === hovered || i === selected) {
      ctx.globalAlpha = 1
      ctx.strokeStyle = i === selected ? palette.foreground : palette.tokens[style.token]
      ctx.lineWidth = i === selected ? 3 : 2
      shapePath(ctx, style.shape, x, y, grown + (i === selected ? 5 : 4))
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1
  ctx.setLineDash([])
}

function fillShape(
  ctx: CanvasRenderingContext2D,
  style: NodeStyle,
  colour: string,
  x: number,
  y: number,
  r: number,
  collapsed: boolean,
  palette: Palette,
) {
  if (style.shape === 'ring' || style.shape === 'disc') {
    // a group: a tinted disc, a solid ring and a filled centre; the ring is dashed while it is folded
    const baseAlpha = ctx.globalAlpha
    ctx.globalAlpha = baseAlpha * 0.22
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = baseAlpha
    ctx.strokeStyle = colour
    ctx.lineWidth = 2
    ctx.setLineDash(collapsed ? [4, 3] : [])
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.arc(x, y, r * 0.42, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  if (style.shape === 'sphere') {
    // shaded from a light highlight at the upper left to the full colour, with no outline
    const sprite = sphereSprite(colour, palette.highlight)
    if (sprite) {
      ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2)
      return
    }
    const gradient = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r)
    gradient.addColorStop(0, mixColours(colour, palette.highlight, 0.55))
    gradient.addColorStop(1, colour)
    ctx.fillStyle = gradient
    shapePath(ctx, 'sphere', x, y, r)
    ctx.fill()
    return
  }
  ctx.fillStyle = colour
  shapePath(ctx, style.shape, x, y, r)
  ctx.fill()
  ctx.strokeStyle = palette.background
  ctx.lineWidth = 1
  ctx.stroke()
}
