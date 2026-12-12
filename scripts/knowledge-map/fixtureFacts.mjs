/** The facts and routes of the small repository in `fixture.mjs` (never run in production). */
import { jobsExtras } from '../reference/pagesFixture.mjs'

const row = (path, type, over = {}) => ({
  path,
  type,
  required: 'no',
  detail: '',
  link: null,
  unique: false,
  indexed: false,
  notes: [],
  section: '',
  access: [],
  hooks: [],
  ...over,
})

export const FACTS = {
  models: [
    {
      slug: 'events',
      kind: 'collection',
      title: 'Events',
      purpose: 'Neighborhood events.',
      versions: [],
      access: [],
      hooks: [],
      graphQL: true,
      rest: true,
      tools: ['findEvents'],
      jobs: [],
      owner: { owner: 'module `events`', file: 'src/modules/events/cms/events.ts' },
      fields: [
        row('title', 'text', { required: 'yes' }),
        row('heroImage', 'upload', { detail: '→ media', link: { to: ['media'], many: false } }),
      ],
    },
    {
      slug: 'media',
      kind: 'collection',
      title: 'Media',
      purpose: '',
      versions: [],
      access: [],
      hooks: [],
      graphQL: true,
      rest: true,
      tools: [],
      jobs: [],
      owner: { owner: 'a plugin or Payload', file: '' },
      fields: [],
    },
  ],
  api: {
    rest: [
      { slug: 'events', kind: 'collection', path: '/api/events', enabled: true, graphQL: true },
    ],
    graphQL: { path: '/api/graphql', playground: '/api/graphql-playground' },
    custom: [],
    routeHandlers: [
      { url: '/api/[...slug]', file: 'src/app/(payload)/api/[...slug]/route.ts', methods: ['GET'] },
      { url: '/api/graphql', file: 'src/app/(payload)/api/graphql/route.ts', methods: ['POST'] },
    ],
    serverActions: [],
    appFiles: [],
    adminPages: [
      { url: '/admin/[[...segments]]', file: 'src/app/(payload)/admin/[[...segments]]/page.tsx' },
    ],
    mcp: {
      path: '/api/mcp',
      auth: { name: 'checkAgentKey', file: 'src/modules/agents/cms/mcp.ts' },
    },
  },
  mcp: {
    auth: { name: 'checkAgentKey', file: 'src/modules/agents/cms/mcp.ts' },
    collectionTools: [
      {
        name: 'findEvents',
        operation: 'find',
        target: 'events',
        description: 'Published events.',
        access: { name: 'anyone', file: 'src/platform/payload/anyone.ts' },
      },
    ],
    customTools: [],
  },
  scheduled: {
    jobs: { tasks: [], runners: [] },
    workflows: [],
    extras: jobsExtras,
  },
}

export const ROUTES = [
  {
    url: '/events',
    kind: 'page',
    file: 'src/app/(frontend)/events/page.tsx',
    entries: ['@/modules/events/server'],
    rendering: 'not stated',
    revalidate: '600',
    staticParams: false,
    metadata: 'x',
    methods: [],
  },
  {
    url: '/events/[slug]',
    kind: 'page',
    file: 'src/app/(frontend)/events/[slug]/page.tsx',
    entries: ['@/modules/events'],
    rendering: 'not stated',
    revalidate: '',
    staticParams: true,
    metadata: 'x',
    methods: [],
  },
]
