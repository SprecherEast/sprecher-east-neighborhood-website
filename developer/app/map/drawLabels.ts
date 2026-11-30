import { DIM } from './drawNodes'
import { chooseLabels, labelWanted, shorten, type LabelBox } from './labels'
import { withAlpha } from './palette'
import { screenRadius, type Scene } from './scene'

/** The name's size and weight by rank: the root, the first level, everything else */
const TIERS = [
  { px: 15, weight: 650 },
  { px: 13, weight: 600 },
  { px: 11.5, weight: 500 },
] as const
/** Padding inside a name's pill */
const PAD_X = 7
const PAD_Y = 3.5

type Placed = { text: string; tier: number; pill: boolean }

export function drawLabels(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { model, shown, points, camera, palette, styles, selected, hovered, focus, matches } = scene
  const routeNodes = new Set(scene.route?.nodes ?? [])
  ctx.textBaseline = 'middle'
  const boxes: LabelBox[] = []
  const placed = new Map<number, Placed>()
  for (let i = 0; i < model.nodes.length; i++) {
    if (!shown[i]) continue
    const node = model.nodes[i]
    const style = styles.nodes[node.type]
    const ring = style.shape === 'ring' || style.shape === 'disc'
    const must = i === selected || i === hovered || routeNodes.has(i)
    const matched = matches.has(i)
    const neighbour = focus?.has(i) === true
    if (!must && !matched && !neighbour && !labelWanted({ depth: model.depth[i], ring }, camera.k))
      continue
    const x = points.x[i] * camera.k + camera.tx
    const y = points.y[i] * camera.k + camera.ty
    if (x < -240 || y < -40 || x > scene.width + 240 || y > scene.height + 40) continue
    // rank: the root, then the groups at the first level, then everything else
    const tier = model.depth[i] === 0 ? 0 : model.depth[i] === 1 && ring ? 1 : 2
    const { px, weight } = TIERS[tier]
    ctx.font = `${weight} ${px}px ${palette.font}`
    const r = screenRadius(scene.radii[i], camera.k)
    const text = must ? node.name : shorten(node.name, tier < 2 ? 30 : 24)
    const pill = tier < 2 || must || matched
    const w = ctx.measureText(text).width + (pill ? PAD_X * 2 : 4)
    const h = px + (pill ? PAD_Y * 2 : 2)
    // a big node is named underneath, centred; a small one to its right
    const below = r >= 10 || ring
    placed.set(i, { text, tier, pill })
    boxes.push({
      id: i,
      x: below ? x - w / 2 : x + r + 5,
      y: below ? y + r + 6 : y - h / 2,
      w,
      h,
      priority:
        (must ? 1000 : 0) +
        (matched ? 500 : 0) +
        (neighbour ? 200 : 0) +
        (3 - tier) * 60 +
        Math.min(scene.descendants[i], 50),
      must,
    })
  }
  const keep = new Set(chooseLabels(boxes))
  for (const box of boxes) {
    const label = placed.get(box.id)
    if (!keep.has(box.id) || !label) continue
    const lit = !focus || focus.has(box.id) || matches.has(box.id)
    // while a part is in focus, only it, what it links to and the root are named, so nothing crowds it
    if (!lit && label.tier > 0) continue
    const { px, weight } = TIERS[label.tier]
    ctx.font = `${weight} ${px}px ${palette.font}`
    ctx.globalAlpha = lit ? 1 : DIM * 3
    const midY = box.y + box.h / 2
    if (label.pill) {
      ctx.fillStyle = withAlpha(palette.card, palette.dark ? 0.78 : 0.86)
      ctx.strokeStyle = withAlpha(palette.border, 0.9)
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1, box.h / 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = palette.foreground
      ctx.fillText(label.text, box.x + PAD_X, midY + 0.5)
    } else {
      ctx.lineJoin = 'round'
      ctx.lineWidth = 3
      ctx.strokeStyle = withAlpha(palette.background, 0.85)
      ctx.strokeText(label.text, box.x + 2, midY)
      ctx.fillStyle = palette.foreground
      ctx.fillText(label.text, box.x + 2, midY)
    }
  }
  ctx.globalAlpha = 1
}
