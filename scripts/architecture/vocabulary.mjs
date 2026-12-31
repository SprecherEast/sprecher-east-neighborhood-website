// The vocabulary of the architecture model (decision record 0026, sections 1.2 to 1.4 and 3.3):
// groups, areas, layers and package families.

import { isBuiltin } from 'node:module'

/** The eight groups (record 1.2). `key` is what `classify` returns. */
export const GROUPS = [
  {
    key: 'business',
    name: 'Business areas',
    purpose: 'What the site does for neighbors: nine bounded contexts',
  },
  {
    key: 'shell',
    name: 'App shell',
    purpose: 'Routes and the two composition roots, where areas are joined',
  },
  {
    key: 'kernel',
    name: 'Shared kernel',
    purpose: 'Small pure types and helpers every area shares, including the shared content base',
  },
  { key: 'design', name: 'Design system', purpose: 'The UI kit and the theme' },
  {
    key: 'services',
    name: 'Platform services',
    purpose: 'Our adapters to the CMS and to outside services',
  },
  {
    key: 'external',
    name: 'External systems and libraries',
    purpose: 'What we do not own: Payload, Next.js, React, SQLite, npm packages, outside services',
  },
  {
    key: 'governance',
    name: 'Governance',
    purpose: 'What we have agreed: decision records, guidelines, agent rules',
  },
  {
    key: 'delivery',
    name: 'Delivery',
    purpose:
      'Who does the work and how it ships: agent skills, AI agents, role guides, process documents, CI workflows, scheduled tasks',
  },
]

/** The nine business areas (record 1.3). `folder` is the name under `src/modules/`. */
export const AREAS = [
  { folder: 'events', name: 'Events', subdomain: 'core' },
  { folder: 'news', name: 'News', subdomain: 'core' },
  { folder: 'agents', name: 'AI agent access', subdomain: 'core' },
  { folder: 'site', name: 'Site pages', subdomain: 'supporting' },
  { folder: 'directory', name: 'Directory', subdomain: 'supporting' },
  { folder: 'contact', name: 'Contact forms', subdomain: 'supporting' },
  { folder: 'roadmap', name: 'Roadmap', subdomain: 'supporting' },
  { folder: 'accounts', name: 'Accounts', subdomain: 'generic' },
  { folder: 'verification', name: 'Email verification', subdomain: 'generic' },
]

/**
 * The area's address file (rule L11, the owner's decision of 2026-12-13 on #1904, #1981): the
 * addresses of the area's own pages, a fact about this website's screens and not a rule, so they
 * stay out of the core. It holds constants and pure string helpers only and imports nothing;
 * `ui/`, `data/`, `cms/` and the entry files may import it, `domain/` and `application/` may not,
 * and `index.ts` may publish it to code outside the area, which reads it only there. Relative to
 * the area's folder; written for every area, though only Accounts has one.
 */
export const ADDRESS_FILE = 'paths.ts'

/**
 * The layers inside an area, its entry files and its address file (record 1.4). `folder` is what
 * `classify` returns.
 */
export const LAYERS = [
  { folder: 'domain/', name: 'Domain rules', role: 'core' },
  { folder: 'application/', name: 'Application layer', role: 'core' },
  { folder: 'data/', name: 'Data access', role: 'adapter' },
  { folder: 'cms/', name: 'CMS schema', role: 'adapter' },
  { folder: 'ui/', name: 'Screens', role: 'adapter' },
  { folder: 'index.ts', name: 'Entry: contract', role: 'core' },
  { folder: 'server.ts', name: 'Entry: composition', role: 'wiring' },
  { folder: 'actions.ts', name: 'Entry: server actions', role: 'adapter' },
  { folder: 'cms.ts', name: 'Entry: CMS registration', role: 'adapter' },
  { folder: ADDRESS_FILE, name: 'Address file', role: 'adapter' },
]

/**
 * The entry file names, without the extension: the only files code outside an area may import. The
 * address file is not one: code outside the area reads it through `index.ts`.
 */
export const ENTRY_FILE_NAMES = LAYERS.filter(
  (l) => l.folder.endsWith('.ts') && l.folder !== ADDRESS_FILE,
).map((l) => l.folder.slice(0, -'.ts'.length))

/** The layer folder names, without the slash. */
export const LAYER_FOLDER_NAMES = LAYERS.filter((l) => l.folder.endsWith('/')).map((l) =>
  l.folder.slice(0, -1),
)

/**
 * The one `data/` file an area's entry files may import (rule L12): the adapter as the composition
 * root binds it to the area's ports, offering the store and the translators it wires into the use
 * cases, never a raw query. Relative to the area's folder.
 */
export const ADAPTER_FILE = 'data/adapter.ts'

/**
 * The areas whose use cases reach storage only through their port (decision 0026 §3.2): lint holds
 * every rule in every area since #1820, and these may have no entry in its baseline either, so they
 * meet L3, L4 and L12 with no exceptions (`lint-baseline.mjs` checks it in CI). Events is the pilot
 * (#1776, #1777), Email verification (#1887), Roadmap (#1910), Directory (#1863), Contact forms
 * (#2004), Accounts (#1909), Site pages (#1920), News (#1877) and AI agent access (#1939) next, the
 * last of the nine; an area joins once its own count is zero.
 */
export const PORTED_AREAS = [
  'events',
  'verification',
  'roadmap',
  'directory',
  'contact',
  'accounts',
  'site',
  'news',
  'agents',
]

/** The generated Payload types: the file, and the alias code imports it by (rule G9). */
export const GENERATED_TYPES_FILE = 'src/payload-types.ts'
export const GENERATED_TYPES_ALIAS = '@/payload-types'

/** The CMS composition root (record 1.6): it joins the areas, so G9 and G10 do not count it. */
export const COMPOSITION_ROOT = 'src/payload.config.ts'

/** The demo data (record 1.6): a permanent, listed exception that talks to Payload directly. */
export const SEED_FOLDER = 'src/endpoints/seed/'

/**
 * Build guards: an import that only makes the build refuse server code in the browser. In business
 * code it is a violation of L3 like any other, tagged as a quick fix (owner, 2026-12-06, #1766): the
 * lint limit that keeps client code from importing a use case does its job, and the guard stays in
 * data/ and server.ts. L1 and L6 do not count it: the guard belongs in data/.
 */
export const BUILD_GUARDS = ['server-only']

/**
 * The shared content base (record 1.7, decision 2): the content types no area owns, whatever area's
 * code defines them today. `key` is the owner the data rules (D2, D3) see. `dataLinks` is the file
 * whose `DATA_LINKS` list holds the base's declared data links (D2): the Payload adapter kit's, since
 * the rows name collection slugs and stored field paths, which stay out of the kernel.
 */
export const CONTENT_BASE = {
  key: 'content-base',
  name: 'Shared content base',
  types: ['categories'],
  dataLinks: 'src/platform/payload/categoryLinks.ts',
}

/** The name of the list an owner's contract declares its data links in (rule D2). */
export const DATA_LINKS_EXPORT = 'DATA_LINKS'

/**
 * Where a business area declares the data links to the content types it owns (rule D2, #1879):
 * its `DATA_LINKS` list, in the same rows as the content base's. Relative to the area's folder:
 * `cms/`, because the rows name collection slugs and stored field paths, Payload's vocabulary.
 */
export const DATA_LINKS_FILE = 'cms/dataLinks.ts'

/** The file of one business area's data links, from its folder name (`AREAS[].folder`). */
export const areaDataLinksFile = (folder) => `src/modules/${folder}/${DATA_LINKS_FILE}`

/**
 * The operations of Payload's Local API (record 3.3, step 4: L8 and D3), as the installed `payload`
 * package names them on its `BasePayload` class. Any call on `payload.db` (the database adapter) or
 * `payload.jobs` (the job queue) is an operation too.
 */
export const PAYLOAD_OPERATIONS = [
  'auth',
  'count',
  'countGlobalVersions',
  'countVersions',
  'create',
  'delete',
  'duplicate',
  'find',
  'findByID',
  'findDistinct',
  'findGlobal',
  'findGlobalVersionByID',
  'findGlobalVersions',
  'findVersionByID',
  'findVersions',
  'forgotPassword',
  'login',
  'resetPassword',
  'restoreGlobalVersion',
  'restoreVersion',
  'sendEmail',
  'unlock',
  'update',
  'updateGlobal',
  'verifyEmail',
]
export const PAYLOAD_SUBSYSTEMS = ['db', 'jobs']

/**
 * The platform services (record 1.2, group 'services'): folders of `src/platform/`. `payload` marks
 * the three adapters that may import Payload packages (rule G8).
 */
export const PLATFORM_SERVICES = [
  { folder: 'payload', payload: true },
  { folder: 'richtext', payload: true },
  { folder: 'email', payload: true },
  { folder: 'turnstile', payload: false },
  { folder: 'seo', payload: false },
  { folder: 'analytics', payload: false },
  { folder: 'service', payload: false },
]

/**
 * Platform services' folder of framework adapters (#1837): the Next.js and React implementations of
 * the core's ports (Background tasks, the Per-request memo), which only an area's entry files bind,
 * through the folder's `index.ts` (`@/platform/service/next`). The rest of `platform/service` is
 * framework-free and open to a use case; nothing in this folder is (L3), whether reached through
 * its entry or by an adapter's own file, and a new adapter put in it is covered without a change.
 */
export const FRAMEWORK_ADAPTERS_FOLDER = 'src/platform/service/next/'

/**
 * The Payload adapter kit's one folder the app shell may import (rule G10's listed exception, the
 * owner's decision of 2026-12-13, #1865): the Payload-made parts that show on public pages, which
 * the site layout renders (the admin bar). A file there imports no other file of the kit and
 * nothing that queries content (the `payload` package, the config, the generated types), so it
 * can't pass the kit or a query on (payload-site.test.mjs pins both). It is still the adapter kit
 * for every other rule (G7, L10). Its name inside the kit:
 */
export const PAYLOAD_SITE_FOLDER_NAME = 'site'
/** The same folder from the repository root: the one place its path is written */
export const PAYLOAD_SITE_FOLDER = `src/platform/payload/${PAYLOAD_SITE_FOLDER_NAME}/`

/**
 * The one definition of "Payload": the package names (globs) and the config alias. The payload
 * family below matches from it and the boundary lint reads it, so the two cannot drift.
 */
export const PAYLOAD_SOURCES = [
  'payload',
  '@payloadcms/*',
  'lexical',
  '@lexical/*',
  '@payload-config',
]

// An import specifier's package name: `next/cache` is `next`, `@payloadcms/ui/rsc` is `@payloadcms/ui`.
const packageName = (specifier) =>
  specifier
    .split('/')
    .slice(0, specifier.startsWith('@') ? 2 : 1)
    .join('/')

// A package-name glob as a regular expression: `*` matches within one name segment.
const globToRegExp = (glob) =>
  new RegExp(`^${glob.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')}$`)

/** True when the import's package name (or the whole alias) is accepted by one of the globs. */
export const matchesSources = (sources, specifier) =>
  sources.some((glob) => globToRegExp(glob).test(packageName(specifier)))

/**
 * Package families (record 3.3, step 1). The first family whose `match` accepts an import wins.
 * `adapterOnly` marks a family the dependency rules allow only in the adapter layers (`data/`, `cms/`,
 * the platform and the Payload config: rules G5, G7, L2, L3, L10), so it is never a library the whole
 * system builds on (the system map's foundation, #1753).
 */
export const PACKAGE_FAMILIES = [
  {
    key: 'payload',
    name: 'Payload',
    sources: PAYLOAD_SOURCES,
    adapterOnly: true,
    match: (s) => matchesSources(PAYLOAD_SOURCES, s),
  },
  { key: 'nextjs', name: 'Next.js', match: (s) => /^(next|server-only)(\/|$)/.test(s) },
  { key: 'react', name: 'React', match: (s) => /^react(-dom)?(\/|$)/.test(s) },
  { key: 'pure', name: 'Listed pure libraries', match: (s) => /^zod(\/|$)/.test(s) },
  {
    key: 'ui-library',
    name: 'UI libraries',
    match: (s) =>
      /^(@radix-ui\/|(class-variance-authority|clsx|tailwind-merge|lucide-react|react-hook-form)(\/|$))/.test(
        s,
      ),
  },
  { key: 'node', name: 'Node built-ins', match: (s) => isBuiltin(s) },
  { key: 'other', name: 'Other packages', match: () => true },
]

/** The family of an import specifier such as `@payloadcms/ui` or `next/cache`. */
export function packageFamily(specifier) {
  return PACKAGE_FAMILIES.find((family) => family.match(specifier)).key
}

/** Whether the rules keep a package's family in the adapter layers (`adapterOnly`). */
export const isAdapterOnly = (specifier) =>
  PACKAGE_FAMILIES.find((family) => family.match(specifier)).adapterOnly === true
