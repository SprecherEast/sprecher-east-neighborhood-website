import type { LineType } from './lineSpec'

/**
 * Every relationship layer the scanner writes, and the kind of line the agreed spec draws it as. This is the one
 * mapping: the drawing (`flow2d.ts`), the legend and switch swatches (`style.ts`) and the layout's length and
 * strength of a line (`spec.ts`) all read it, so a layer looks and pulls the same everywhere.
 */
export const LAYER_TYPES: Readonly<Record<string, LineType>> = {
  structure: 'other',
  docs: 'mention',
  code: 'uses',
  ui: 'flow',
  data: 'data',
  api: 'flow',
  mcp: 'flow',
  jobs: 'flow',
  libraries: 'uses',
  ci: 'uses',
  skills: 'applies',
  agents: 'applies',
  rules: 'applies',
}

/** The line type of a layer; one the map has not heard of is "other". */
export const layerType = (layer: string): LineType => LAYER_TYPES[layer] ?? 'other'
