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

import { labelPriority, labelRequired } from './labelPlan'
import { FADED } from './fade'
import { labelText } from './names3d'
import { nodeColour, type Look } from './paint2d'
import { mixColours, withAlpha, type Palette } from './palette'
import type { ViewNode } from './view'

/** The largest a faded node is drawn in 3D, in the graph's units. */
export const FADED_RADIUS = 3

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

/** The parts of a node's 3D object the restyling changes. */
export type Parts = { body: MeshPhongMaterial; halo: Sprite; label?: Sprite; aspect: number }

/**
 * A name on a pill, as a sprite at its node's middle that always faces the camera, keeps one size on screen
 * whatever the distance (`sizeAttenuation` off) and is never hidden behind a sphere; `declutter3d.ts` sizes it and
 * moves it beside its sphere through its centre point.
 */
function labelSprite(text: string, palette: Palette, strong: boolean) {
  const px = 44
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  const font = `${strong ? 600 : 500} ${px}px ${palette.font}`
  ctx.font = font
  const w = Math.ceil(ctx.measureText(text).width + px)
  const h = Math.ceil(px * 1.7)
  canvas.width = w
  canvas.height = h
  ctx.font = font
  ctx.fillStyle = withAlpha(palette.card, 0.88)
  ctx.beginPath()
  ctx.roundRect(0, 0, w, h, h / 2)
  ctx.fill()
  ctx.fillStyle = palette.foreground
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, w / 2, h / 2)
  const sprite = new Sprite(
    new SpriteMaterial({
      map: new CanvasTexture(canvas),
      depthTest: false,
      depthWrite: false,
      transparent: true,
      sizeAttenuation: false,
    }),
  )
  sprite.renderOrder = 10
  sprite.visible = false
  return { sprite, aspect: w / h }
}

/** The colour of a node in 3D: the centre keeps its highlight colour; the flat map draws it in the primary green. */
export function colour3d(node: ViewNode, look: Pick<Look, 'palette' | 'areas'>): string {
  return node.level === 'root' ? look.palette.highlight : nodeColour(node, look)
}

/** A node in 3D: a glossy sphere in its colour, lit by the scene, with a soft glow; restyled in place by `restyle3d`. */
export function nodeObject(node: ViewNode, look: Pick<Look, 'palette' | 'areas'>): Group {
  const colour = colour3d(node, look)
  const group = new Group()
  const body = new MeshPhongMaterial({
    color: colour,
    emissive: colour,
    emissiveIntensity: 0.12,
    shininess: 90,
    specular: mixColours(look.palette.highlight, colour, 0.5),
    transparent: true,
  })
  group.add(new Mesh(sphereOf(node.radius), body))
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
  const parts: Parts = { body, halo, aspect: 1 }
  group.userData.parts = parts
  return group
}

/** A node with the 3D object the graph library made for it. */
export type WithObject = ViewNode & { __threeObj?: Group }

/**
 * Brings one node's 3D object up to date with the focus and the selection, without making it again: a faded node
 * keeps a tenth of its strength, shrinks and loses its glow, the selected one glows brighter, and a node that should be
 * named gets its name (made once, then shown or hidden by `declutter3d`).
 */
export function restyleNode(node: ViewNode, object: Group, look: Look) {
  const parts = object.userData.parts as Parts | undefined
  if (!parts) return
  const lit = !look.focus || look.focus.nodes.has(node.id)
  parts.body.opacity = lit ? 1 : FADED
  // a faded node shrinks to a small sphere, so a large area leaves no pale ball behind the focus
  object.children[0]?.scale.setScalar(lit ? 1 : Math.min(1, FADED_RADIUS / node.radius))
  parts.body.emissiveIntensity = node.id === look.selected ? 0.45 : 0.12
  parts.halo.visible = lit && (node.part < 0 || look.focus !== null)
  const named = labelPriority(node, look.focus, look.selected)
  if (named !== null && !parts.label) {
    const made = labelSprite(labelText(node), look.palette, node.part < 0)
    object.add(made.sprite)
    parts.label = made.sprite
    parts.aspect = made.aspect
  }
  if (parts.label) {
    parts.label.userData.priority = named
    parts.label.userData.required = labelRequired(node, look.focus, look.selected)
    if (named === null) parts.label.visible = false
  }
}

/** `restyleNode` for every node that has its 3D object. */
export function restyle3d(nodes: readonly ViewNode[], look: Look) {
  for (const node of nodes as readonly WithObject[])
    if (node.__threeObj) restyleNode(node, node.__threeObj, look)
}
