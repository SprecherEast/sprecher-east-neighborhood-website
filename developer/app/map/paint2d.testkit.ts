import type { Palette } from './palette'
import type { ViewNode } from './view'

/** A theme and a closed area for the drawing's tests. */
export const palette = {
  dark: false,
  background: '#ffffff',
  foreground: '#111111',
  highlight: '#ffffff',
  muted: '#666666',
  glow: '#22aa66',
  primary: '#22aa66',
  card: '#ffffff',
  font: 'sans-serif',
  tokens: {},
} as unknown as Palette
export const area: ViewNode = {
  id: 'c:big',
  part: -1,
  level: 'cluster',
  module: 'site',
  collapsed: true,
  cluster: 'big',
  group: 'big',
  label: 'Big',
  kind: 'area',
  tone: 0,
  size: 150,
  radius: 36,
  x: 0,
  y: 0,
}
