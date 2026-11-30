import type { MapModel } from './model'
import type { Styles } from './style'

/** What each tab of the details panel is given. */
export type DetailsContentProps = {
  model: MapModel
  styles: Styles
  node: number
  /** The name of the area the part belongs to, which the panel can close */
  areaLabel: string
  editorFolder: string
  onSelect: (node: number) => void
  onCloseArea: () => void
  onTrace: () => void
}

export const humanise = (key: string) =>
  key.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())
