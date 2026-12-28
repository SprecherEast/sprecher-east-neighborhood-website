import fs from 'node:fs'
import path from 'node:path'

import { exampleAnchor } from '../../../scripts/reference/exampleNames.mjs'

import type { NavComponent, NavGroup } from './filterNav'
import { oneLine } from './oneLine'

/** The generated list of every shared component (`npm run docs:generate`); not committed, so a build makes it first. */
export const INDEX_PATH = 'docs/reference/showcase-index.json'

/** The parts of the index the shell reads (its format: docs/ui/showcase-examples.md). */
type IndexComponent = {
  name: string
  group: string
  groupTitle: string
  file: string
  description: string
  usedBy: { files: string[] }
  examples: { items: (ExampleSource & { title: string; anchor: string })[] } | null
}

/** Where an example is, and whether a server page or a client component draws it (docs/ui/showcase-examples.md). */
export type ExampleSource = { name: string; file: string; kind: 'server' | 'client' }
export type ShowcaseComponent = NavComponent & {
  /** What it is, in one line */
  description: string
  /** Its source file */
  file: string
  /** The files of the site that use it, without the component gallery's own */
  usedBy: string[]
  /** The configuration its panel draws, the first of its examples; null while it has none */
  preview: ExampleSource | null
}
export type ShowcaseGroup = Omit<NavGroup, 'components'> & {
  id: string
  components: ShowcaseComponent[]
}

/** The old component gallery (`/dev/gallery`) shows every component, so a file of it is not a use on the site. */
export const GALLERY = 'src/app/(frontend)/dev/gallery/'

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
    const { name, group: slug, groupTitle, file: source, description, usedBy } = component
    const examples = component.examples?.items ?? []
    const group = groups.get(slug) ?? {
      slug,
      id: `group-${slug}`,
      title: groupTitle,
      components: [],
    }
    groups.set(slug, group)
    const id = exampleAnchor(name)
    group.components.push({
      name,
      id,
      description: oneLine(description),
      file: source,
      usedBy: usedBy.files.filter((used) => !used.startsWith(GALLERY)),
      configurations: examples.map(({ title, anchor }) => ({ title, id: `${id}--${anchor}` })),
      preview: examples[0]
        ? { name: examples[0].name, file: examples[0].file, kind: examples[0].kind }
        : null,
    })
  }
  return [...groups.values()]
}

/** Only what the side navigation needs, so a page does not carry what the list shows twice. */
export const navOf = (groups: ShowcaseGroup[]): NavGroup[] =>
  groups.map(({ slug, title, components }) => ({
    slug,
    title,
    components: components.map(({ name, id, configurations }) => ({
      name,
      id,
      configurations,
    })),
  }))
