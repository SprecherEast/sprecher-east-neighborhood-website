// How the scanner sees each new or baselined dependency rule of decision record 0026 (record 3.3, steps 3 and 4).
// A matcher takes one fact and says whether it breaks the rule. The facts:
//
// - `import`: `{ kind, from, to }`, one import of a source file (`importFact` builds it).
// - `payload-query`: `{ kind, from }`, an object shaped as Local API arguments in a file.
// - `payload-call`: `{ kind, from, operation }`, a call of a Payload operation in a file.
// - `content-access`: `{ kind, from, owner }`, a Payload operation on a content type that `owner`
//   (an area folder, or the shared content base's key) owns, its type read by the compiler.
// - `reference`: `{ kind, fromOwner, toOwner }`, a relation field between two content types.
// - `adapter-export`: `{ kind, from }`, an export of an area's adapter file other than its typed
//   adapter (`readAdapterExports`).
//
// `from` and `to` are `{ path, group, area, layer }` from `classify`; `to` also has `family`, the
// package family of a package (and of the `@payload-config` alias), else null. Enforced rules have
// no matcher: lint refuses their breaks. Baselined rules keep theirs, so the map still shows the
// breaks the lint baseline holds until they are fixed.

import { classify } from './classify.mjs'
import {
  ADAPTER_FILE,
  BUILD_GUARDS,
  COMPOSITION_ROOT,
  FRAMEWORK_ADAPTERS_FOLDER,
  GENERATED_TYPES_FILE,
  PAYLOAD_SITE_FOLDER,
  PAYLOAD_SOURCES,
  SEED_FOLDER,
  matchesSources,
  packageFamily,
} from './vocabulary.mjs'

/** The kinds of fact a matcher takes, as above. */
export const FACT = {
  import: 'import',
  payloadQuery: 'payload-query',
  payloadCall: 'payload-call',
  contentAccess: 'content-access',
  reference: 'reference',
  adapterExport: 'adapter-export',
}

const place = (path) => ({ path, ...classify(path) })

/**
 * The `import` fact of one import of `file` (`{ specifier, resolved, package }`, as the scanner reads
 * it), or null when no rule can count it: a local file the compiler did not resolve. A build guard's
 * `to.guard` is true.
 */
export function importFact(file, { specifier, resolved, package: name }) {
  const payload = matchesSources(PAYLOAD_SOURCES, specifier)
  if (resolved)
    return {
      kind: FACT.import,
      from: place(file),
      to: { ...place(resolved), family: payload ? 'payload' : null },
    }
  if (!payload && !name && !specifier.startsWith('node:')) return null
  return {
    kind: FACT.import,
    from: place(file),
    to: {
      path: null,
      group: null,
      area: null,
      layer: null,
      family: packageFamily(specifier),
      guard: BUILD_GUARDS.includes(specifier),
    },
  }
}

// --- what the rules ask about a place --------------------------------------------------------

const anyImport = (fact) => fact.kind === FACT.import && !fact.from.path.startsWith(SEED_FOLDER)
// a build guard counts only for L3 (BUILD_GUARDS says why)
const isImport = (fact) => anyImport(fact) && !fact.to.guard
const inLayer = (place, ...layers) => place.group === 'business' && layers.includes(place.layer)
const ownArea = (fact, ...layers) => inLayer(fact.to, ...layers) && fact.to.area === fact.from.area
const isKernel = (to) => to.group === 'kernel'
const isPure = (to) => to.family === 'pure'
const isAdapterKit = (to) => to.group === 'services' && to.area === 'payload'
const isFramework = (to) => ['nextjs', 'react'].includes(to.family)
// Platform services' framework adapters (#1837): only an area's entry files bind them, so the
// other layers count an import of them as a framework import (#1909)
const isFrameworkAdapter = (to) => Boolean(to.path?.startsWith(FRAMEWORK_ADAPTERS_FOLDER))
const generatedTypesAllowed = (from) =>
  inLayer(from, 'data/', 'cms/') ||
  (from.group === 'services' && ['payload', 'richtext'].includes(from.area)) ||
  from.path === COMPOSITION_ROOT

/** One matcher per new rule, by id. */
export const MATCHERS = {
  G6: (f) => isImport(f) && f.from.group === 'kernel' && !isKernel(f.to) && !isPure(f.to),
  G7: (f) =>
    isImport(f) &&
    f.from.group === 'design' &&
    (f.to.family === 'payload' || f.to.group === 'services'),
  G9: (f) => isImport(f) && f.to.path === GENERATED_TYPES_FILE && !generatedTypesAllowed(f.from),
  // The kit's site/ folder is G10's one listed exception (#1865); every other rule counts it
  G10: (f) =>
    isImport(f) &&
    f.from.group === 'shell' &&
    f.from.path !== COMPOSITION_ROOT &&
    isAdapterKit(f.to) &&
    !f.to.path?.startsWith(PAYLOAD_SITE_FOLDER),
  L1: (f) =>
    isImport(f) &&
    inLayer(f.from, 'domain/') &&
    !ownArea(f, 'domain/') &&
    !isKernel(f.to) &&
    !isPure(f.to),
  L2: (f) => f.kind === FACT.payloadQuery && inLayer(f.from, 'domain/'),
  // L4 counts the use case's own data/; L3 counts everything else outside domain/, the kernel,
  // platform/service outside its framework adapters' folder, and the listed pure libraries
  L3: (f) =>
    anyImport(f) &&
    inLayer(f.from, 'application/') &&
    !ownArea(f, 'domain/', 'application/', 'data/') &&
    !isKernel(f.to) &&
    !(
      f.to.group === 'services' &&
      f.to.area === 'service' &&
      !f.to.path.startsWith(FRAMEWORK_ADAPTERS_FOLDER)
    ) &&
    !isPure(f.to),
  L4: (f) => isImport(f) && inLayer(f.from, 'application/') && ownArea(f, 'data/'),
  L6: (f) =>
    isImport(f) && inLayer(f.from, 'data/') && (isFramework(f.to) || isFrameworkAdapter(f.to)),
  // Lint refuses our own folders; the scan sees a framework a hook calls itself (#1765)
  L7: (f) =>
    isImport(f) && inLayer(f.from, 'cms/') && (isFramework(f.to) || isFrameworkAdapter(f.to)),
  L8: (f) => f.kind === FACT.payloadCall && inLayer(f.from, 'cms/'),
  L10: (f) =>
    isImport(f) &&
    inLayer(f.from, 'ui/') &&
    (ownArea(f, 'data/') ||
      f.to.family === 'payload' ||
      isAdapterKit(f.to) ||
      isFrameworkAdapter(f.to)),
  // Binding the adapter is the entry files' job (record 1.4): its one file is not a raw data/ read
  // ...and that file exports only the area's adapter, so the exemption passes no raw read through
  L12: (f) =>
    (f.kind === FACT.adapterExport && inLayer(f.from, 'data/')) ||
    (isImport(f) &&
      inLayer(f.from, 'server.ts', 'actions.ts', 'cms.ts') &&
      ownArea(f, 'data/') &&
      f.to.path !== `src/modules/${f.to.area}/${ADAPTER_FILE}`),
  // A link the target's owner declares in its contract is allowed (`readDataLinks`)
  D2: (f) =>
    f.kind === FACT.reference &&
    Boolean(f.fromOwner && f.toOwner) &&
    f.fromOwner !== f.toOwner &&
    !f.declared,
  D3: (f) =>
    f.kind === FACT.contentAccess &&
    inLayer(f.from, 'data/', 'cms/') &&
    Boolean(f.owner) &&
    f.owner !== f.from.area,
}

/** The `from` of a fact read from a file's text: the file's place in the model. */
export const fileFact = (kind, file, extra = {}) => ({ kind, from: place(file), ...extra })
