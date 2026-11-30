import { DIM } from './drawNodes'
import { chooseLabels, labelWanted, shorten, type Box, type LabelBox } from './labels'
import { withAlpha } from './palette'
import { countBadge, screenRadius, type Scene } from './scene'

/** The name's size and weight by rank: the root, the first level, everything else */
const TIERS = [
  { px: 15, weight: 600 },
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
  // every node on screen and its count badge: no name is ever put on one
  const obstacles: Box[] = []
  for (let i = 0; i < model.nodes.length; i++) {
    if (!shown[i]) continue
    const x = points.x[i] * camera.k + camera.tx
    const y = points.y[i] * camera.k + camera.ty
    const r = screenRadius(scene.radii[i], camera.k)
    if (x < -r || y < -r || x > scene.width + r || y > scene.height + r) continue
    // a part faded behind the focus does not keep a name away
    if (focus && !focus.has(i)) continue
    // groups and spheres are round; the other shapes fill their box closely enough to count as it
    const round = ['ring', 'disc', 'sphere'].includes(styles.nodes[model.nodes[i].type].shape)
    obstacles.push({ x: x - r, y: y - r, w: r * 2, h: r * 2, owner: i, round })
    const badge = countBadge(scene, i, x, y, r)
    if (badge) obstacles.push(badge) // not even its own name may cover a badge
  }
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
    // rank: the root, then the primary parts (the modules), then everything else
    const tier = model.depth[i] === 0 ? 0 : style.primary ? 1 : 2
    // while a part is in focus, only it, what it links to and the root are named, so nothing crowds it
    if (focus && !focus.has(i) && !matched && tier > 0) continue
    const { px, weight } = TIERS[tier]
    ctx.font = `${weight} ${px}px ${palette.font}`
    const r = screenRadius(scene.radii[i], camera.k)
    const text = must ? node.name : shorten(node.name, tier < 2 ? 30 : 24)
    const pill = tier < 2 || must || matched
    const w = ctx.measureText(text).width + (pill ? PAD_X * 2 : 4)
    const h = px + (pill ? PAD_Y * 2 : 2)
    // a big node is named underneath, a small one to its right; if that is taken, the other sides, then the corners,
    // then the same a little further out, keeping only places fully on screen
    const places = (gap: number) => {
      const under = { x: x - w / 2, y: y + r + gap }
      const right = { x: x + r + gap, y: y - h / 2 }
      const left = { x: x - r - gap - w, y: y - h / 2 }
      const over = { x: x - w / 2, y: y - r - gap - h }
      const d = r * 0.72 + gap
      const corners = [
        { x: x + d, y: y + d },
        { x: x - d - w, y: y + d },
        { x: x + d, y: y - d - h },
        { x: x - d - w, y: y - d - h },
      ]
      return [
        ...(r >= 10 || ring ? [under, right, left, over] : [right, under, left, over]),
        ...corners,
      ]
    }
    const onScreen = (at: { x: number; y: number }) =>
      at.x >= 4 && at.y >= 4 && at.x + w <= scene.width - 4 && at.y + h <= scene.height - 4
    // only the names that matter most may move further out, and then only straight above or below their part, centred
    // on it: a name pushed far to one side would read as another part's
    const centred = (gap: number) => places(gap).filter((at) => Math.abs(at.x + w / 2 - x) < 1)
    const all = must || tier < 2 ? [...places(5), ...centred(18), ...centred(34)] : places(5)
    const order = all.filter(onScreen)
    // at rest the root is always named; while a part is in focus, the focus comes first
    const always = must || (tier === 0 && !focus)
    // the root may be named on its own disc rather than over another part: first if it is free, else as the fallback
    const ownDisc = tier === 0 ? { x: x - w / 2, y: y - h / 2 } : undefined
    if (ownDisc) order.push(ownDisc)
    if (order.length === 0 && !always) continue
    if (order.length === 0) order.push(all[0])
    placed.set(i, { text, tier, pill })
    boxes.push({
      id: i,
      ...order[0],
      options: order.slice(1),
      w,
      h,
      priority:
        (must ? 1000 : 0) +
        (matched ? 500 : 0) +
        (neighbour ? 200 : 0) +
        (3 - tier) * 60 +
        Math.min(scene.descendants[i], 50),
      must: always,
      fallback: ownDisc,
    })
  }
  for (const box of chooseLabels(boxes, obstacles)) {
    const label = placed.get(box.id)
    if (!label) continue
    const lit = !focus || focus.has(box.id) || matches.has(box.id)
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
