// The target ports of decision record 0026 (section 3.2), one row per row of its table: the model's
// copy, which the scanner reads. The record stays the source; `ports.test.mjs` checks the two agree.
//
// Decided by the record, word for word: `name` (the Port column), `usedBy.text`, `implementedBy.text`
// and `replaces` (the 3.1 item numbers; empty for "already right", with `source` for "new, from 1.8").
//
// Derived: engineering choices made to draw the record (3.3 steps 5 and 6), not decided by it, so they
// change without a new record:
//
// - `label`: a short name for the map, when the record's is long.
// - `areas`: the business areas that each get their own copy of the port; none means one port. A
//   kernel port used by several areas (the Suggestion intake) is declared once and bound by each.
// - `home`: the folder the port lives in. `{area}` stands for each area. A port with no area lives in
//   the shared kernel when code outside the business areas implements it (rule G3: platform
//   services import no area) or several areas use it.
// - `file`: the file the port is declared in, when that is settled (an area's storage ports live in
//   `domain/ports.ts`, as the record's issue says), else null: the port stays to build.
// - `usedBy.paths`, `implementedBy.paths`, `boundIn`: where its lines start. `fromFindings` adds the
//   parts that hold the findings it resolves as users.
// - `resolves`: which to-remove findings it replaces. Each selector names a new rule and narrows by
//   `targets`, `exceptTargets`, `targetLayer`, `files` and `areas` (the finding's area; an area's own
//   port defaults to its own area). `port` limits the selector to one area's copy.

import { AREAS, CONTENT_BASE, DATA_LINKS_FILE } from './vocabulary.mjs'

const STORAGE_AREAS = ['events', 'news', 'site', 'directory', 'accounts', 'agents', 'verification']
const KERNEL = 'src/platform/lib'
const AREA = 'src/modules/{area}'
const DOMAIN = `${AREA}/domain`
const PORTS_FILE = `${DOMAIN}/ports.ts`
const AREA_FOLDERS = AREAS.map((area) => area.folder)

const port = (row) => ({
  areas: [],
  file: null,
  boundIn: [],
  resolves: [],
  ...row,
  usedBy: { paths: [], fromFindings: false, ...row.usedBy },
  implementedBy: { paths: [], ...row.implementedBy },
})

export const PORTS = [
  port({
    key: 'storage',
    name: 'A storage port per area that has `data/`: Events, News, Site pages, Directory, Accounts, AI agent access, Email verification',
    label: 'Storage port',
    areas: STORAGE_AREAS,
    home: DOMAIN,
    file: PORTS_FILE,
    usedBy: { text: "That area's use cases", paths: [`${AREA}/application`] },
    implementedBy: { text: "The area's `data/` (Payload)", paths: [`${AREA}/data`] },
    boundIn: [`${AREA}/server.ts`],
    replaces: [12, 14, 15],
    resolves: [
      { rule: 'L4' },
      { rule: 'L12' },
      { rule: 'L10', targetLayer: 'data/' },
      // item 15: the site header and footer screens also read the adapter kit; they take plain
      // props from the port, bound in server.ts (#1916)
      {
        rule: 'L10',
        files: [
          'src/modules/site/ui/SiteHeaderBar.client.tsx',
          'src/modules/site/ui/SiteFooter.tsx',
        ],
      },
    ],
  }),
  port({
    key: 'contact-storage',
    name: 'Storage ports for Contact forms',
    label: 'Storage ports',
    areas: ['contact'],
    home: DOMAIN,
    file: PORTS_FILE,
    usedBy: {
      text: 'Its use cases, which its hooks reach through `ContactFlows`',
      paths: [`${AREA}/application`, `${AREA}/cms`],
    },
    implementedBy: { text: 'A new `data/` (Payload)', paths: [`${AREA}/data`] },
    // Payload's composition root binds the hooks' flows (#1881); server.ts the screens' reads
    boundIn: [`${AREA}/server.ts`, `${AREA}/cms.ts`],
    replaces: [18],
    // Its held emails go out through its own `FormEmailSender` (#1882), so the area's sends count too
    resolves: [{ rule: 'L8' }],
  }),
  port({
    key: 'plan-source',
    name: 'Plan source (Roadmap)',
    label: 'Plan source',
    areas: ['roadmap'],
    home: DOMAIN,
    file: PORTS_FILE,
    usedBy: { text: 'Roadmap use cases', paths: [`${AREA}/application`] },
    implementedBy: { text: '`data/`', paths: [`${AREA}/data`] },
    boundIn: [`${AREA}/server.ts`],
    replaces: [12],
    resolves: [{ rule: 'L4' }],
  }),
  port({
    key: 'request-context',
    name: 'Request context: draft flag, who is asking',
    home: KERNEL,
    file: `${KERNEL}/viewer.ts`,
    usedBy: { text: 'Use cases, as an argument', fromFindings: true },
    implementedBy: {
      text: 'The app shell reads Next.js and passes it; the viewer type is built (`viewer.ts`, #1857)',
      paths: ['src/app'],
    },
    replaces: [8],
    resolves: [{ rule: 'L3', targets: ['next/headers'] }],
  }),
  port({
    key: 'background-tasks',
    name: 'Background tasks ("after the response")',
    home: KERNEL,
    file: `${KERNEL}/backgroundTasks.ts`,
    // the use cases take it as an argument (#1835), so their folder draws the line once its finding is gone
    usedBy: {
      text: 'Accounts use cases',
      paths: ['src/modules/accounts/application'],
      fromFindings: true,
    },
    implementedBy: {
      text: 'The Next.js adapter in `platform/service` (`nextBackgroundTasks`, #1835)',
      paths: ['src/platform/service'],
    },
    replaces: [8],
    resolves: [{ rule: 'L3', targets: ['next/server'], areas: ['accounts'] }],
  }),
  port({
    key: 'request-memo',
    name: 'Per-request memo',
    home: 'src/platform/service',
    file: 'src/platform/service/next/requestMemo.ts',
    usedBy: { text: 'Applied in `server.ts`' },
    implementedBy: {
      text: 'A React adapter in `platform/service` (`requestMemo`, #1858)',
      paths: ['src/platform/service'],
    },
    boundIn: [`${AREA}/server.ts`],
    replaces: [9],
    resolves: [{ rule: 'L3', targets: ['react'] }],
  }),
  port({
    key: 'content-changed',
    name: 'Content changed',
    home: KERNEL,
    file: `${KERNEL}/contentChanged.ts`,
    usedBy: {
      text: 'Storage adapters and hooks announce; the cache adapter listens',
      // the hooks are built in the adapter kit and registered by each area's collections (#1765)
      paths: [
        'src/platform/payload/contentChangeHooks.ts',
        ...['directory', 'events', 'news', 'site'].map((a) => `src/modules/${a}/cms`),
      ],
      fromFindings: true,
    },
    implementedBy: { text: 'A Next.js adapter', paths: ['src/app/nextContentChanged.ts'] },
    replaces: [20],
    resolves: [{ rule: 'L7' }],
  }),
  port({
    key: 'session',
    name: 'Session and cookies',
    // the kernel's web request port (#1899): Site pages and AI agent access can bind it too
    home: KERNEL,
    file: `${KERNEL}/webRequest.ts`,
    usedBy: {
      text: 'Accounts `data/`, given the request by the composition root',
      paths: ['src/modules/accounts/data'],
    },
    implementedBy: {
      text: 'The Next.js adapter in `platform/service` (`nextWebRequest`, #1899)',
      paths: ['src/platform/service'],
    },
    boundIn: ['src/modules/accounts/server.ts', 'src/modules/accounts/actions.ts'],
    replaces: [19],
    resolves: [{ rule: 'L6' }],
  }),
  port({
    key: 'authorization-server',
    name: 'Authorization server',
    areas: ['agents'],
    home: DOMAIN,
    file: PORTS_FILE,
    usedBy: { text: 'AI agent access use cases', paths: [`${AREA}/application`] },
    implementedBy: {
      text: 'The OAuth library adapter (`createAuthorizationServer`, #1926)',
      paths: [`${AREA}/data/oauth/authorizationServer.ts`],
    },
    boundIn: [`${AREA}/server.ts`, `${AREA}/actions.ts`],
    replaces: [13],
    resolves: [{ rule: 'L3', targets: ['@node-oauth/oauth2-server', 'payload'] }],
  }),
  port({
    key: 'email-sender',
    name: 'Email sender',
    home: KERNEL,
    file: `${KERNEL}/emailSender.ts`,
    usedBy: {
      text: 'Email verification, Accounts, Contact forms use cases',
      paths: [
        ...['verification', 'accounts', 'contact'].map((a) => `src/modules/${a}/application`),
        // until #1809 lifts the flow into a use case, the hook takes the port
        'src/modules/contact/cms/acknowledgeSender.ts',
      ],
    },
    implementedBy: {
      text: 'The email adapter (`payloadEmailSender`, #1808)',
      paths: ['src/platform/email'],
    },
    boundIn: ['src/payload.config.ts'],
    replaces: [18],
    // Contact forms' held emails carry from, reply-to, cc and bcc, so they have a port of their own
    resolves: [{ rule: 'L8', targets: ['payload.sendEmail'], areas: ['accounts', 'verification'] }],
  }),
  port({
    key: 'human-verifier',
    name: '`HumanVerifier` (exists)',
    home: KERNEL,
    file: `${KERNEL}/humanCheck.ts`,
    usedBy: {
      text: 'Accounts, Contact forms, Email verification',
      paths: ['accounts', 'contact', 'verification'].map((a) => `src/modules/${a}`),
    },
    implementedBy: { text: '`platform/turnstile`', paths: ['src/platform/turnstile'] },
    replaces: [],
  }),
  port({
    key: 'chart-adapter',
    name: '`ChartAdapter` (exists)',
    home: 'src/platform/ui/chart',
    file: 'src/platform/ui/chart/chartAdapter.ts',
    usedBy: { text: '`Chart`', paths: ['src/platform/ui/chart/Chart.tsx'] },
    implementedBy: {
      text: 'css, text, visx adapters',
      paths: ['src/platform/ui/chart/adapters'],
    },
    replaces: [],
  }),
  port({
    key: 'categorized',
    name: 'Categorized trait and tags (the shared content base, 1.7)',
    home: KERNEL,
    file: `${KERNEL}/categorized.ts`,
    usedBy: { text: 'Events, News, Site pages, AI agent access', fromFindings: true },
    implementedBy: { text: 'The Payload adapter kit', paths: ['src/platform/payload'] },
    replaces: [21, 22],
    resolves: CONTENT_BASE.types.flatMap((type) => [
      { rule: 'D2', targets: [`collection:${type}`] },
      { rule: 'D3', targets: [`collection:${type}`] },
    ]),
  }),
  port({
    key: 'account-reference',
    name: 'Account reference (Accounts contract)',
    areas: ['accounts'],
    home: DOMAIN,
    // built for News (#1880): the type and its names read, which the Payload composition root
    // hands News for a post's authors
    file: `${DOMAIN}/accountReference.ts`,
    usedBy: { text: 'News, AI agent access', fromFindings: true },
    implementedBy: {
      text: 'Accounts (built for News: `AccountReference` and its names read, #1880)',
      paths: [AREA],
    },
    boundIn: ['src/payload.config.ts'],
    replaces: [21, 22],
    resolves: [
      { rule: 'D2', targets: ['collection:users'], areas: ['news', 'agents'] },
      { rule: 'D3', targets: ['collection:users'], areas: ['news', 'agents'] },
    ],
  }),
  // Each owner's list of the links other areas' content types may hold to its types (D2, #1879):
  // a copy per area that declares one, taking the D2 findings that point at that area's types,
  // whichever area holds the field
  port({
    key: 'data-links',
    name: "Declared data links: each owner's list in `cms/dataLinks.ts`",
    label: 'Declared data links',
    areas: ['events', 'news', 'accounts'],
    home: `${AREA}/cms`,
    file: `${AREA}/${DATA_LINKS_FILE}`,
    usedBy: { text: "Other areas' content types that point at the owner's", fromFindings: true },
    implementedBy: { text: 'Events, News, Accounts' },
    replaces: [21],
    resolves: [
      { rule: 'D2', targets: ['collection:events'], areas: AREA_FOLDERS, port: 'events' },
      { rule: 'D2', targets: ['collection:posts'], areas: AREA_FOLDERS, port: 'news' },
    ],
  }),
  port({
    key: 'suggestion-intake',
    name: 'Suggestion intake (Events and News contracts)',
    areas: ['events', 'news'],
    home: KERNEL,
    file: `${KERNEL}/suggestions.ts`,
    usedBy: { text: 'AI agent access', fromFindings: true },
    implementedBy: { text: 'Events, News', paths: [AREA] },
    replaces: [23],
    resolves: [
      { rule: 'D3', targets: ['collection:events'], areas: ['agents'], port: 'events' },
      { rule: 'D3', targets: ['collection:posts'], areas: ['agents'], port: 'news' },
    ],
  }),
  port({
    key: 'image-ref',
    name: '`ImageRef` (our type), `RichTextValue` (opaque)',
    home: KERNEL,
    usedBy: { text: 'Every area', fromFindings: true },
    implementedBy: {
      text: 'Built by the adapter kit (`toImageRef` exists); read only by the renderer',
      paths: ['src/platform/payload'],
    },
    replaces: [1, 5, 24],
    resolves: [
      // the kernel's content types and the UI kit's media props: the same import breaks G9 too
      { rule: 'G6', files: [`${KERNEL}/content.ts`] },
      { rule: 'G7', files: ['src/platform/ui/mediaProps.ts'] },
      { rule: 'G9', files: [`${KERNEL}/content.ts`, 'src/platform/ui/mediaProps.ts'] },
    ],
  }),
  port({
    key: 'permissions',
    name: 'Permission rules: what each role may do (1.8)',
    home: KERNEL,
    file: `${KERNEL}/permissions.ts`,
    usedBy: { text: "Use cases, and Payload's access checks as a second lock" },
    implementedBy: {
      text: 'The Payload adapter kit answers through them (built, `permissions.ts`, #1857)',
      paths: ['src/platform/payload'],
    },
    replaces: [],
    // not from a 3.1 item: from the owner's answer recorded in 1.8
    source: '1.8',
  }),
]
