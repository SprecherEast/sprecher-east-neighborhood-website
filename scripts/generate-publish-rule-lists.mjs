// Builds `src/modules/agents/domain/publishRule.generated.ts` (#1502) from the intelligence files
// that define what it holds: `intelligence/safety.yaml` (what a safety item means, what is
// routine, #1658, and the sources always held for a person), `intelligence/sources.yaml` (which
// sources are official, which wait for the owner, #2232, and where each one's items are) and
// `intelligence/pipeline.yaml` (the fewest days of notice an event needs, which the site's
// publisher checks too, #1976). `src/` may not import from `intelligence/` (module boundaries), so
// the server reads this generated copy, and `generate-publish-rule-lists.test.mjs` fails when it
// differs from what this script makes from the YAML: the YAML files stay the one definition.
//
// Run: npm run generate:publish-rule
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import prettier from 'prettier'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const TARGET = path.join(root, 'src/modules/agents/domain/publishRule.generated.ts')
const SAFETY = path.join(root, 'intelligence/safety.yaml')
const SOURCES = path.join(root, 'intelligence/sources.yaml')
const PIPELINE = path.join(root, 'intelligence/pipeline.yaml')

// js-yaml comes with eslint; JSON_SCHEMA keeps dates as strings
const yaml = createRequire(import.meta.url)('js-yaml')
const load = (file) => yaml.load(readFileSync(file, 'utf8'), { schema: yaml.JSON_SCHEMA })

/**
 * Where an address is: its host without `www.`, and the first part of its path (`/` for the site's
 * root), both lowercase; or null for a value that is not a web address. A source's items sit in
 * the section its registry addresses point to, and other sources share the host (the City's site
 * holds the police reports and the City's news), so the host alone cannot tell them apart.
 */
const locationOf = (value) => {
  if (typeof value !== 'string') return null
  try {
    const { hostname, pathname } = new URL(value)
    const host = hostname.replace(/^www\./, '').toLowerCase()
    return host ? { host, path: `/${pathname.split('/')[1] ?? ''}`.toLowerCase() } : null
  } catch {
    return null
  }
}

const byText = (a, b) => `${a.host}${a.path}`.localeCompare(`${b.host}${b.path}`)

/** Every location of a source's canonical, feed and example addresses, once each. */
const locationsOf = (source) => {
  const found = [source.canonicalUrl, source.feedUrl, source.example?.url].map(locationOf)
  const unique = new Map(
    found.filter(Boolean).map((place) => [`${place.host}${place.path}`, place]),
  )
  return [...unique.values()].sort(byText)
}

const byId = (a, b) => a.id.localeCompare(b.id)

/** The safety definition's `routine`: text, or the build stops, so the copy never lacks it. */
export function routineOf(safety) {
  const routine = safety?.routine
  if (typeof routine !== 'string' || routine.trim() === '') {
    throw new Error('intelligence/safety.yaml has no routine definition.')
  }
  return routine
}

/**
 * The ids of the registry's sources whose entry says every item waits for the owner (#2232). Only
 * `true` says so; any other value stops the build, so a mistyped entry is never left trusted.
 */
export function ownersSourcesOf(registry) {
  const sources = registry?.sources ?? []
  return sources
    .filter((source) => {
      if (!Object.hasOwn(source, 'waitsForOwner')) return false
      if (source.waitsForOwner === true) return true
      throw new Error(`The source ${source.id} has a waitsForOwner that is not true.`)
    })
    .map((source) => source.id)
}

/**
 * What the publish rule reads, from the parsed YAML: the safety definition's version, meaning,
 * routine and safety sources; the always-held sources with their locations, which are the safety
 * sources and the registry's sources that wait for the owner; and each official source that is not
 * always held, with its locations. An always-held source the registry cannot locate, or a
 * definition with no routine, stops the build: its links could not be held, or the copy would lack
 * the definition.
 */
export function publishRuleLists(safety, registry) {
  const routine = routineOf(safety)
  const sources = registry?.sources ?? []
  const heldIds = new Set([...safety.sources, ...ownersSourcesOf(registry)])
  const held = [...heldIds].sort().map((id) => {
    const source = sources.find((entry) => entry.id === id)
    const locations = source ? locationsOf(source) : []
    if (locations.length === 0) {
      throw new Error(
        `The always-held source ${id} has no web address in intelligence/sources.yaml.`,
      )
    }
    return { id, locations }
  })
  // A held source is never trusted: the rule holds it first, and the list stays what it means
  const trusted = sources
    .filter((source) => source.reliability === 'official' && !heldIds.has(source.id))
    .map((source) => ({ id: source.id, locations: locationsOf(source) }))
    .sort(byId)
  return {
    safety: {
      version: safety.version,
      meaning: safety.meaning,
      routine,
      sources: [...safety.sources].sort(),
    },
    held,
    trusted,
  }
}

/** The pipeline's `minLeadDays`: a whole number of days, 0 or more, or the build stops. */
export function minLeadDaysOf(pipeline) {
  const days = pipeline?.minLeadDays
  if (!Number.isInteger(days) || days < 0) {
    throw new Error('intelligence/pipeline.yaml has no whole minLeadDays of 0 or more.')
  }
  return days
}

/** The file's text, formatted as the repository formats TypeScript. */
export async function renderPublishRuleFile() {
  const { safety, held, trusted } = publishRuleLists(load(SAFETY), load(SOURCES))
  const minLeadDays = minLeadDaysOf(load(PIPELINE))
  const text = `// Generated by scripts/generate-publish-rule-lists.mjs from intelligence/safety.yaml,
// intelligence/sources.yaml and intelligence/pipeline.yaml (#1502, #1976). Do not edit: change the
// YAML and run \`npm run generate:publish-rule\`. A test fails when this file differs from the YAML.

/**
 * \`intelligence/safety.yaml\`: what a safety item means, what is routine, and the sources always
 * held for a person.
 */
export const SAFETY_DEFINITION = ${JSON.stringify(safety, null, 2)} as const

/** Where a source's items are: a host, and the first part of the path (\`/\` for the whole site). */
export type SourceLocation = { host: string; path: string }

/**
 * The always-held sources' locations: \`safety.yaml\`'s sources and those whose registry entry says
 * \`waitsForOwner\`. A link there is held, whatever source the item names.
 */
export const ALWAYS_HELD_SOURCES: readonly { id: string; locations: readonly SourceLocation[] }[] = ${JSON.stringify(held)}

/**
 * The official sources of \`intelligence/sources.yaml\` that are not always held, each with the
 * locations its links may be on.
 */
export const TRUSTED_SOURCES: readonly { id: string; locations: readonly SourceLocation[] }[] = ${JSON.stringify(trusted)}

/** \`intelligence/pipeline.yaml\`'s \`minLeadDays\`: the fewest days of notice a new event needs. */
export const MIN_LEAD_DAYS = ${minLeadDays}
`
  const options = (await prettier.resolveConfig(TARGET)) ?? {}
  return prettier.format(text, { ...options, filepath: TARGET })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(TARGET, await renderPublishRuleFile())
  console.log(`Wrote ${path.relative(root, TARGET)}`)
}
