import { oneLine } from './oneLine'

/** A prop as the generated index holds it (docs/ui/showcase-examples.md). */
export type IndexProperty = {
  name: string
  type: string
  optional: boolean
  doc: string
  /** Whether it is one of the component's `cva` variants */
  variant: boolean
  options: (string | number | boolean)[] | null
}

/** A property as the showcase names it. */
export type ShowcaseProperty = {
  name: string
  required: boolean
  variant: boolean
  /** The values it can take, when it is one of a few */
  options: string[]
  /** What it takes, in a word, when it is not one of a few */
  kind: string
  /** What it controls, in a line; empty when its code does not say */
  description: string
}

const LITERALS = /^("[^"]*"|\d+)( \| ("[^"]*"|\d+))+$/

function kindOf(type: string): string {
  if (type.includes('=>')) return 'function'
  if (/React(Node|Element|Portal)/.test(type)) return 'content'
  if (type === 'boolean') return 'yes or no'
  if (type === 'string') return 'text'
  if (/^(readonly )?\w+\[\]/.test(type)) return 'list'
  return type === 'number' ? 'number' : 'data'
}

/**
 * What can be set on a component, in the words of the showcase. `className` is left out: every component takes it, for
 * its place on a page, so it says nothing about the one shown.
 */
export const propertiesOf = (props: IndexProperty[]): ShowcaseProperty[] =>
  props
    .filter(({ name }) => name !== 'className')
    .map(({ name, type, optional, doc, variant, options }) => {
      const literals = LITERALS.test(type) ? type.replaceAll('"', '').split(' | ') : []
      return {
        name,
        required: !optional,
        variant,
        options: options?.map(String) ?? literals,
        kind: kindOf(type),
        description: oneLine(doc),
      }
    })
