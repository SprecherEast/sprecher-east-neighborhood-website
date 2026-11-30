import type { Styles } from './style'
import type { MapModel } from './model'

/** What each tab of the details panel is given. */
export type DetailsContentProps = {
  model: MapModel
  styles: Styles
  node: number
  pinned: boolean
  folded: boolean
  editorFolder: string
  onSelect: (node: number) => void
  onTogglePin: () => void
  onToggleFold: () => void
  onTrace: () => void
}

export const humanise = (key: string) =>
  key.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())
