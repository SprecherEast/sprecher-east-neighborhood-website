import fs from 'node:fs'
import path from 'node:path'

import type { NavComponent, NavConfiguration, NavGroup } from './filterNav'

/** The generated list of every shared component (`npm run docs:generate`); not committed, so a build makes it first. */
export const INDEX_PATH = 'docs/reference/showcase-index.json'

/** The parts of the index the shell reads (its format: docs/ui/showcase-examples.md). */
type IndexComponent = {
  name: string
  group: string
  groupTitle: string
  usedBy: { count: number }
  examples: { items: { title: string; anchor: string; purpose: string }[] } | null
}

type ShowcaseConfiguration = NavConfiguration & { purpose: string }
type ShowcaseComponent = Omit<NavComponent, 'configurations'> & {
  /** How many files of the site use it */
  uses: number
  configurations: ShowcaseConfiguration[]
}
export type ShowcaseGroup = Omit<NavGroup, 'components'> & {
  id: string
  components: ShowcaseComponent[]
}

const idOf = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()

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
  for (const { name, group: slug, groupTitle, usedBy, examples } of components) {
    const group = groups.get(slug) ?? {
      slug,
      id: `group-${slug}`,
      title: groupTitle,
      components: [],
    }
    groups.set(slug, group)
    const id = idOf(name)
    group.components.push({
      name,
      id,
      uses: usedBy.count,
      configurations: (examples?.items ?? []).map(({ title, anchor, purpose }) => ({
        title,
        id: `${id}--${anchor}`,
        purpose: purpose.replaceAll('`', ''),
      })),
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
      configurations: configurations.map(({ title: configuration, id: at }) => ({
        title: configuration,
        id: at,
      })),
    })),
  }))
