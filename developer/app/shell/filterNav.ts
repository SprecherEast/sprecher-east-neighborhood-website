import { exampleTitle } from '../../../scripts/reference/exampleNames.mjs'

/** One place the side navigation leads to: a component, or one of its configurations. `id` is its place on its page. */
export type NavTarget = { id: string; href: string }
export type NavConfiguration = NavTarget & { title: string }
export type NavComponent = NavTarget & { name: string; configurations: NavConfiguration[] }
export type NavGroup = {
  slug: string
  title: string
  /** The page its smaller components share */
  href: string
  components: NavComponent[]
}

const wordsOf = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean)

/** What a component's name is searched by: as written, and as separate words (`KeyFacts`, "key facts"). */
const nameText = (name: string) => `${name} ${exampleTitle(name)}`.toLowerCase()

const holds = (text: string, words: string[]) => words.every((word) => text.includes(word))
const configurationText = (component: NavComponent, { title }: NavConfiguration) =>
  `${nameText(component.name)} ${title.toLowerCase()}`

/**
 * The groups with only what a search finds: a component by its name, with all its configurations, or a
 * configuration by its name (alone or with its component's), under its component. A blank search finds all.
 */
export function filterNav(groups: NavGroup[], query: string): NavGroup[] {
  const words = wordsOf(query)
  if (words.length === 0) return groups
  return groups.flatMap((group) => {
    const components = group.components.flatMap((component) => {
      if (holds(nameText(component.name), words)) return [component]
      const configurations = component.configurations.filter((c) =>
        holds(configurationText(component, c), words),
      )
      return configurations.length > 0 ? [{ ...component, configurations }] : []
    })
    return components.length > 0 ? [{ ...group, components }] : []
  })
}

type Candidate = { target: NavTarget; label: string; text: string }

/** Where Enter leads: the exact name, else a name that starts with the search, else the first match. */
export function bestMatch(groups: NavGroup[], query: string): NavTarget | null {
  const words = wordsOf(query)
  if (words.length === 0) return null
  const phrase = words.join(' ')
  const found = groups
    .flatMap((group) => group.components)
    .flatMap((component): Candidate[] => [
      {
        target: component,
        label: component.name.toLowerCase(),
        text: nameText(component.name),
      },
      ...component.configurations.map((configuration) => ({
        target: configuration,
        label: configuration.title.toLowerCase(),
        text: configurationText(component, configuration),
      })),
    ])
    .filter(({ text }) => holds(text, words))
  const best =
    found.find(({ label }) => label === phrase) ??
    found.find(({ label }) => label.startsWith(phrase)) ??
    found[0]
  return best?.target ?? null
}
