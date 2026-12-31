import fs from 'node:fs'
import path from 'node:path'

import type { ExampleSettings } from '@/platform/ui/example'

import { exampleAnchor } from '../../../scripts/reference/exampleNames.mjs'

import type { NavGroup } from './filterNav'
import { oneLine } from './oneLine'
import { propertiesOf, type IndexProperty, type ShowcaseProperty } from './properties'

/** The generated list of every shared component (`npm run docs:generate`); not committed, so a build makes it first. */
export const INDEX_PATH = 'docs/reference/showcase-index.json'

/** Where an example is, and whether a server page or a client component draws it (docs/ui/showcase-examples.md). */
export type ExampleSource = { name: string; file: string; kind: 'server' | 'client' }

type IndexExample = ExampleSource & {
  title: string
  anchor: string
  purpose: string
  settings: ExampleSettings
  source: string
}
/** The parts of the index the showcase reads (its format: docs/ui/showcase-examples.md). */
type IndexComponent = {
  name: string
  group: string
  groupTitle: string
  file: string
  description: string
  props: IndexProperty[]
  inheritedProps: number
  usedBy: { files: string[] }
  examples: { items: IndexExample[] } | null
}

/** One configuration of a component. `id` is its place on a page, `href` leads to it from anywhere. */
export type ShowcaseExample = Omit<IndexExample, 'anchor'> & { id: string; href: string }
export type ShowcaseComponent = {
  name: string
  id: string
  href: string
  /** What it is, in one line */
  description: string
  /** Its source file */
  file: string
  /** The files of the site that use it, without the component gallery's own */
  usedBy: string[]
  /** What can be set on it */
  properties: ShowcaseProperty[]
  /** Whether it takes the attributes of the element or component it wraps as well */
  inherits: boolean
  examples: ShowcaseExample[]
}
export type ShowcaseGroup = {
  slug: string
  id: string
  title: string
  components: ShowcaseComponent[]
}

/** The old component gallery (`/dev/gallery`) shows every component, so a file of it is not a use on the site. */
export const GALLERY = 'src/app/(frontend)/dev/gallery/'

/** From this many examples on, a component with something to set has enough to show for a page of its own. */
const ENOUGH_FOR_A_PAGE = 3

/**
 * Whether a component has its own page (#1534): several configurations, and a variant or a setting to try. The others
 * share their group's page, so a checkbox does not take a page to itself.
 */
export const hasOwnPage = ({
  examples,
  properties,
}: {
  examples: Pick<ShowcaseExample, 'settings'>[]
  properties: ShowcaseProperty[]
}) =>
  examples.length >= ENOUGH_FOR_A_PAGE &&
  (properties.some(({ variant }) => variant) ||
    examples.some(({ settings }) => Object.keys(settings).length > 0))

export const pageHref = (slug: string) => `/showcase/${slug}/`

function readComponent(component: IndexComponent): ShowcaseComponent {
  const { name, group, file, description, usedBy, props, inheritedProps } = component
  const id = exampleAnchor(name)
  const examples = component.examples?.items ?? []
  const properties = propertiesOf(props)
  const own = hasOwnPage({ examples, properties })
  const page = pageHref(own ? id : group)
  // The browser follows a link with a `#` itself, so the folder a preview is served from is part of it; the router
  // adds that folder to the others
  const place = (at: string) => `${process.env.DEVELOPER_BASE_PATH ?? ''}${page}#${at}`
  return {
    name,
    id,
    href: own ? page : place(id),
    description: oneLine(description),
    file,
    usedBy: usedBy.files.filter((used) => !used.startsWith(GALLERY)),
    properties,
    inherits: inheritedProps > 0,
    examples: examples.map(({ anchor, ...example }) => ({
      ...example,
      purpose: example.purpose.replaceAll('`', ''),
      id: `${id}--${anchor}`,
      href: place(`${id}--${anchor}`),
    })),
  }
}

/** Every shared component of the repository at `root`, grouped and in the order of the generated index. */
export function readShowcase(root: string): ShowcaseGroup[] {
  const file = path.join(root, INDEX_PATH)
  if (!fs.existsSync(file)) {
    throw new Error(
      `The showcase needs ${INDEX_PATH}, which is not there. Run \`npm run docs:generate\` first (\`npm run developer:build\` does it for you).`,
    )
  }
  const { components } = JSON.parse(fs.readFileSync(file, 'utf8')) as {
    components: IndexComponent[]
  }
  const groups = new Map<string, ShowcaseGroup>()
  for (const component of components) {
    const { group: slug, groupTitle: title } = component
    const group = groups.get(slug) ?? { slug, id: `group-${slug}`, title, components: [] }
    groups.set(slug, group)
    group.components.push(readComponent(component))
  }
  return [...groups.values()]
}

/** Only what the side navigation needs, so a page does not carry what the list shows twice. */
export const navOf = (groups: ShowcaseGroup[]): NavGroup[] =>
  groups.map(({ slug, title, components }) => ({
    slug,
    title,
    href: pageHref(slug),
    components: components.map(({ name, id, href, examples }) => ({
      name,
      id,
      href,
      configurations: examples.map((example) => ({
        title: example.title,
        id: example.id,
        href: example.href,
      })),
    })),
  }))
