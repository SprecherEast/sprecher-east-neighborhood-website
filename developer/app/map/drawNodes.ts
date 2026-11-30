import { withAlpha, type Palette } from './palette'
import { clamp01, screenRadius, type Scene } from './scene'
import { shapePath } from './shapes'
import { drawGlow, drawSprite, glowSprite, shadedSprite, type Lighting } from './sprites'
import type { NodeStyle } from './style'

/** How faint a node is while another is in focus and it is not linked to it */
export const DIM = 0.16

const easeOutBack = (t: number) => {
  const c = 1.70158
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2)
}

/** How far a node has grown in, 0 to 1, from when it appeared; a node from long ago is grown. */
export function grownShare(scene: Scene, node: number): number {
  const bornAt = scene.born.get(node)
  return scene.motion && bornAt !== undefined ? clamp01((scene.time - bornAt) / 0.5) : 1
}

export function lightingOf(palette: Palette): Lighting {
  return {
    highlight: palette.highlight,
    background: palette.background,
    shadow: palette.dark ? withAlpha(palette.background, 0.9) : withAlpha(palette.foreground, 0.22),
  }
}

const isGroup = (style: NodeStyle) => style.shape === 'ring' || style.shape === 'disc'

export function drawNodes(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { model, shown, points, camera, palette, styles, focus, selected, hovered, radii } = scene
  const routeNodes = new Set(scene.route?.nodes ?? [])
  const light = lightingOf(palette)
  const order: number[] = []
  for (let i = 0; i < model.nodes.length; i++) if (shown[i]) order.push(i)
  // bigger things first, so a small node is never hidden under a big one; the focus last, on top
  order.sort((a, b) => radii[b] - radii[a])
  if (scene.focusNode >= 0) {
    order.splice(order.indexOf(scene.focusNode), 1)
    order.push(scene.focusNode)
  }
  for (const i of order) {
    const node = model.nodes[i]
    const style = styles.nodes[node.type]
    const x = points.x[i] * camera.k + camera.tx
    const y = points.y[i] * camera.k + camera.ty
    const full = screenRadius(radii[i], camera.k)
    if (x < -full * 3 || y < -full * 3 || x > scene.width + full * 3 || y > scene.height + full * 3)
      continue
    const age = grownShare(scene, i)
    const r = age < 1 ? full * Math.max(0.01, easeOutBack(age)) : full
    const colour = palette.tokens[style.token]
    // a group wears its module's colour on its ring, so it matches the territory its parts spread over
    const territory = scene.moduleTokens.get(model.moduleOf[i])
    const groupColour = territory ? palette.tokens[territory] : colour
    const lit = !focus || focus.has(i) || scene.matches.has(i) || routeNodes.has(i)
    const alpha = (lit ? 1 : DIM) * Math.min(1, age * 2)
    const hot = i === selected || i === hovered

    // a glow: breathing round the root and the modules, steady round the part in focus
    const glow = glowSprite(isGroup(style) ? groupColour : colour)
    if (glow && lit && ((model.depth[i] <= 1 && isGroup(style)) || hot)) {
      const breathe = scene.motion ? 1 + Math.sin(scene.time * 1.1 + i) * 0.07 : 1
      ctx.globalAlpha = alpha * (hot ? 0.9 : 0.4)
      drawGlow(ctx, glow, x, y, r * (hot ? 2.6 : 2.1) * breathe)
    }

    ctx.globalAlpha = alpha
    if (isGroup(style)) drawGroup(ctx, scene, i, style, groupColour, colour, x, y, r, light)
    else {
      const sprite = shadedSprite(style.shape, colour, light)
      if (sprite) drawSprite(ctx, sprite, x, y, r)
      else {
        ctx.fillStyle = colour
        shapePath(ctx, style.shape, x, y, r)
        ctx.fill()
      }
    }

    if (scene.pinned.has(i)) {
      ctx.strokeStyle = palette.foreground
      ctx.lineWidth = 1.5
      ctx.setLineDash([2, 3])
      shapePath(ctx, style.shape, x, y, r + 4)
      ctx.stroke()
      ctx.setLineDash([])
    }
    if (scene.gapNodes.has(i) && camera.k > 0.25) {
      ctx.strokeStyle = palette.warning
      ctx.lineWidth = 1.5
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.arc(x, y, r + 6, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
    }
    if (scene.matches.has(i) || routeNodes.has(i) || hot) {
      ctx.globalAlpha = 1
      ctx.strokeStyle = i === selected ? palette.foreground : colour
      ctx.lineWidth = i === selected ? 2.5 : 2
      shapePath(ctx, style.shape, x, y, r + (i === selected ? 5 : 4))
      ctx.stroke()
      if (i === selected && scene.motion) ripple(ctx, scene, x, y, r, colour)
    }
  }
  ctx.globalAlpha = 1
  ctx.setLineDash([])
}

/** A ring that spreads out from the selected part and fades, every two seconds. */
function ripple(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  x: number,
  y: number,
  r: number,
  colour: string,
) {
  const t = (scene.time % 2) / 2
  ctx.globalAlpha = (1 - t) * 0.6
  ctx.strokeStyle = colour
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(x, y, r + 6 + t * r * 1.4, 0, Math.PI * 2)
  ctx.stroke()
}

/**
 * A group: a tinted disc with a solid ring and a shaded centre; the ring is dashed while it is folded, and a folded
 * group wears the number of parts inside it.
 */
function drawGroup(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  i: number,
  style: NodeStyle,
  colour: string,
  coreColour: string,
  x: number,
  y: number,
  r: number,
  light: Lighting,
) {
  const { palette } = scene
  const base = ctx.globalAlpha
  const folded = scene.collapsed.has(i)
  const disc = ctx.createRadialGradient(x, y - r * 0.3, r * 0.1, x, y, r)
  disc.addColorStop(0, withAlpha(colour, palette.dark ? 0.34 : 0.26))
  disc.addColorStop(1, withAlpha(colour, palette.dark ? 0.14 : 0.1))
  ctx.fillStyle = disc
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = colour
  ctx.lineWidth = Math.max(1.25, Math.min(2.25, r * 0.05))
  ctx.setLineDash(folded ? [Math.max(3, r * 0.22), Math.max(2.5, r * 0.14)] : [])
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  const core = shadedSprite('sphere', coreColour, light)
  const coreR = r * (style.shape === 'disc' ? 0.42 : 0.36)
  if (core) drawSprite(ctx, core, x, y, coreR)
  const count = scene.descendants[i]
  if (folded && count > 0 && r >= 16) {
    // the badge: how many parts are folded inside, on the ring at the upper right
    const text = String(count)
    ctx.font = `600 10px ${palette.font}`
    const w = Math.max(16, ctx.measureText(text).width + 9)
    const bx = x + r * 0.707
    const by = y - r * 0.707
    ctx.globalAlpha = base
    ctx.fillStyle = palette.card
    ctx.strokeStyle = colour
    ctx.lineWidth = 1.25
    ctx.beginPath()
    ctx.roundRect(bx - w / 2, by - 8, w, 16, 8)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = palette.foreground
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, bx, by + 0.5)
    ctx.textAlign = 'left'
  }
}
