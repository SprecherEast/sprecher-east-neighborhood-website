import {
  CanvasTexture,
  Group,
  Mesh,
  MeshPhongMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
} from 'three'

import { labelPriority } from './labelPlan'
import { FADED, nodeColour, type Look } from './paint2d'
import { mixColours, withAlpha } from './palette'
import type { ViewNode } from './view'

const geometries = new Map<number, SphereGeometry>()
const glowTextures = new Map<string, Texture>()

/** One sphere shape per size (rounded), shared by every node of that size. */
function sphereOf(radius: number) {
  const key = Math.round(radius)
  let known = geometries.get(key)
  if (!known) {
    known = new SphereGeometry(key, 28, 20)
    geometries.set(key, known)
  }
  return known
}

/** A soft round light in the theme's light colour, drawn once per theme and tinted per node. */
function glow(light: string): Texture {
  const known = glowTextures.get(light)
  if (known) return known
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32)
  g.addColorStop(0, withAlpha(light, 0.9))
  g.addColorStop(1, withAlpha(light, 0))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const texture = new CanvasTexture(canvas)
  glowTextures.set(light, texture)
  return texture
}

/** A name on a pill, as a sprite that always faces the camera; sized in world units from the node's size. */
function labelSprite(text: string, look: Look, strong: boolean): Sprite {
  const { palette } = look
  const px = 40
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  const font = `${strong ? 600 : 500} ${px}px ${palette.font}`
  ctx.font = font
  const w = Math.ceil(ctx.measureText(text).width + px)
  const h = Math.ceil(px * 1.7)
  canvas.width = w
  canvas.height = h
  ctx.font = font
  ctx.fillStyle = withAlpha(palette.card, 0.85)
  ctx.beginPath()
  ctx.roundRect(0, 0, w, h, h / 2)
  ctx.fill()
  ctx.fillStyle = palette.foreground
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, w / 2, h / 2)
  const sprite = new Sprite(
    new SpriteMaterial({ map: new CanvasTexture(canvas), depthWrite: false, transparent: true }),
  )
  const height = strong ? 13 : 9
  sprite.scale.set((height * w) / h, height, 1)
  return sprite
}

/**
 * A node in 3D: a glossy sphere in its kind's colour lit by the scene, a soft glow, and its name below when it
 * matters (the same rule as in 2D). Faded nodes keep a tenth of their strength.
 */
export function nodeObject(node: ViewNode, look: Look): Group {
  const colour = nodeColour(node, look.palette)
  const lit = !look.focus || look.focus.nodes.has(node.id)
  const opacity = lit ? 1 : FADED
  const group = new Group()
  const selected = node.id === look.selected
  const material = new MeshPhongMaterial({
    color: colour,
    emissive: colour,
    emissiveIntensity: selected ? 0.45 : 0.12,
    shininess: 90,
    specular: mixColours(look.palette.highlight, colour, 0.5),
    transparent: !lit,
    opacity,
  })
  group.add(new Mesh(sphereOf(node.radius), material))
  if (lit && (node.part < 0 || look.focus)) {
    const halo = new Sprite(
      new SpriteMaterial({
        map: glow(look.palette.highlight),
        color: colour,
        transparent: true,
        opacity: look.palette.dark ? 0.35 : 0.22,
        depthWrite: false,
      }),
    )
    halo.scale.set(node.radius * 4.2, node.radius * 4.2, 1)
    group.add(halo)
  }
  if (labelPriority(node, look.focus, look.selected, 1) !== null) {
    const text = node.part < 0 ? `${node.label}  ${node.size}` : node.label
    const label = labelSprite(text, look, node.part < 0 || selected)
    label.position.set(0, -(node.radius + 9), 0)
    group.add(label)
  }
  return group
}
