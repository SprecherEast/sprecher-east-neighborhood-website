import { chooseLabels, labelWanted, shorten, type LabelBox } from './labels'
import { screenRadius, type Scene } from './scene'

const LABEL_FONT_PX = 12

export function drawLabels(ctx: CanvasRenderingContext2D, scene: Scene) {
  const {
    model,
    shown,
    points,
    camera,
    palette,
    styles,
    selected,
    hovered,
    focus,
    matches,
    route,
  } = scene
  const routeNodes = new Set(route?.nodes ?? [])
  ctx.font = `500 ${LABEL_FONT_PX}px ${palette.font}`
  ctx.textBaseline = 'middle'
  const boxes: LabelBox[] = []
  const text = new Map<number, string>()
  for (let i = 0; i < model.nodes.length; i++) {
    if (!shown[i]) continue
    const node = model.nodes[i]
    const style = styles.nodes[node.type]
    const ring = style.shape === 'ring' || style.shape === 'disc'
    const must = i === selected || i === hovered || routeNodes.has(i)
    const matched = matches.has(i)
    const neighbour = focus?.has(i) === true && camera.k >= 0.45
    if (!must && !matched && !neighbour && !labelWanted({ depth: model.depth[i], ring }, camera.k))
      continue
    const x = points.x[i] * camera.k + camera.tx
    const y = points.y[i] * camera.k + camera.ty
    if (x < -200 || y < -20 || x > scene.width + 200 || y > scene.height + 20) continue
    const r = screenRadius(style, camera.k)
    const label = i === selected || i === hovered ? node.name : shorten(node.name, 26)
    const w = ctx.measureText(label).width
    text.set(i, label)
    boxes.push({
      id: i,
      x: x + r + 4,
      y: y - LABEL_FONT_PX / 2 - 1,
      w: w + 4,
      h: LABEL_FONT_PX + 2,
      priority:
        (must ? 1000 : 0) +
        (matched ? 500 : 0) +
        (ring ? 50 : 0) +
        (10 - Math.min(model.depth[i], 9)) +
        (neighbour ? 40 : 0),
      must,
    })
  }
  const keep = new Set(chooseLabels(boxes))
  ctx.lineJoin = 'round'
  for (const box of boxes) {
    if (!keep.has(box.id)) continue
    const label = text.get(box.id)
    if (label === undefined) continue
    ctx.globalAlpha = focus && !focus.has(box.id) && !matches.has(box.id) ? 0.4 : 1
    ctx.lineWidth = 3.5
    ctx.strokeStyle = palette.background
    ctx.strokeText(label, box.x, box.y + box.h / 2)
    ctx.fillStyle = palette.foreground
    ctx.fillText(label, box.x, box.y + box.h / 2)
  }
  ctx.globalAlpha = 1
}
