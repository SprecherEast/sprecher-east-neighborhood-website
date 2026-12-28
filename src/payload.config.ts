import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { formBuilderPlugin } from '@payloadcms/plugin-form-builder'
import { mcpPlugin } from '@payloadcms/plugin-mcp'
import { nestedDocsPlugin } from '@payloadcms/plugin-nested-docs'
import { redirectsPlugin } from '@payloadcms/plugin-redirects'
import { searchPlugin } from '@payloadcms/plugin-search'
import { seoPlugin } from '@payloadcms/plugin-seo'
import type { GenerateTitle, GenerateURL } from '@payloadcms/plugin-seo/types'
import sharp from 'sharp'
import path from 'path'
import { buildConfig, type Plugin } from 'payload'
import { fileURLToPath } from 'url'

import type { Event, Page, Post } from '@/payload-types'
import {
  accountNamesFor,
  agentAccounts,
  keepAccountEmails,
  noVerifyMutation,
  PasskeyChallenges,
  passkeyChallengeRetentionTask,
  Passkeys,
  SocialLinkRequests,
  socialLinkRetentionTask,
  Users,
} from '@/modules/accounts/cms'
import {
  AgentReviews,
  AgentRuns,
  createAgentReviewItems,
  createMcpOptions,
  createPublisherTask,
  createRunRetentionTask,
  mcpAnswersWhenDone,
  OAuthClients,
  OAuthTokens,
  PublishRuleSettings,
  withRunKeepers,
} from '@/modules/agents/cms'
import {
  contactRetentionTask,
  createFormBuilderOptions,
  FormBlock,
  keepSendersWithMessages,
  markSubmissionsConfirmed,
} from '@/modules/contact/cms'
import { createFaq, createResources, TeamMembers } from '@/modules/directory/cms'
import {
  createEvents,
  eventsForAgents,
  eventSuggestions,
  EventsThisWeekBlock,
} from '@/modules/events/cms'
import {
  Categories,
  createPosts,
  postsForAgents,
  postSuggestions,
  searchOptions,
  TopIssuesBlock,
} from '@/modules/news/cms'
import {
  createPagesCollection,
  createRedirectsOptions,
  Footer,
  Header,
  rememberOldAddresses,
  SITE_LAYOUT_BLOCKS,
} from '@/modules/site/cms'
import { createEmailVerification } from '@/modules/verification/cms'
import { categoriesForAgents } from '@/platform/payload/categoryAgentView'
import { Media } from '@/platform/payload/media'
import { defaultLexical } from '@/platform/payload/defaultLexical'
import { SQLITE_BUSY_TIMEOUT_MS } from '@/platform/payload/sqliteBusyTimeout'
import { isAdminBoolean, isAdminOrEditor, isAdminOrEditorBoolean } from '@/platform/payload/roles'
import { getServerSideURL } from '@/platform/lib/getURL'
import { SITE_NAME } from '@/platform/seo/siteName'
import { emailAdapterFromEnv } from '@/platform/email/emailAdapter'
import { payloadEmailSender } from '@/platform/email/payloadEmailSender'
import { restrictEditLocks } from '@/platform/payload/restrictEditLocks'
import { restrictJobStats } from '@/platform/payload/restrictJobStats'
import { ADMIN_FORGOT_ROUTE, ADMIN_ROUTE } from '@/platform/lib/adminRoutes'
import { JOB_RUNNERS } from '@/platform/payload/jobRunners'
import { documentHref } from '@/platform/lib/documentHref'
import { expireCacheTag } from '@/platform/payload/expireCacheTag'
import { nextContentChanged } from '@/app/nextContentChanged'
import { EVENT_CONTENT } from '@/modules/events'
import { POST_CONTENT } from '@/modules/news'
import { PAGE_CONTENT } from '@/modules/site'
import { joinContentChanged } from '@/platform/lib/contentChanged'

// A save announces what changed. The Next.js adapter refreshes the pages that show it (#1765), and
// site remembers a renamed item's old address as a redirect to the item itself (#838)
const contentChanged = joinContentChanged(
  nextContentChanged({
    pageHref: (slug) => documentHref('pages', slug),
    expireTag: expireCacheTag,
  }),
  rememberOldAddresses({ pages: PAGE_CONTENT, posts: POST_CONTENT, events: EVENT_CONTENT }),
)
// Modules meet here (0008): contact's form, events' "this week" strip (#122) and news's top
// issues (#484) join site's blocks
const Pages = createPagesCollection({
  layoutBlocks: [...SITE_LAYOUT_BLOCKS, FormBlock, EventsThisWeekBlock, TopIssuesBlock],
  contentChanged,
})
// Email confirmation by link (#183): once an address is confirmed, its contact messages are too.
// Retention (#274): a confirmed address stays while a message from it is kept, or an account
// uses it. Each side is bound to one request, as the email sender is: the listener to the
// confirming request and the keepers to the task's, so their work stays in its transaction (#1903)
const {
  collection: EmailConfirmations,
  emailConfirmerFor,
  retentionTask: confirmationRetentionTask,
} = createEmailVerification({
  onConfirmedFor: (req) => [markSubmissionsConfirmed(req)],
  keepersFor: (req) => [keepSendersWithMessages(req), keepAccountEmails(req)],
  emailSenderFor: payloadEmailSender,
})

const generateTitle: GenerateTitle<Post | Page | Event> = ({ doc }) => {
  return doc?.title || SITE_NAME
}

const generateURL: GenerateURL<Post | Page | Event> = ({ doc, collectionConfig }) => {
  const url = getServerSideURL()

  if (!doc?.slug) return url

  if (collectionConfig?.slug === 'events') {
    return `${url}/events/${doc.slug}`
  }

  if (collectionConfig?.slug === 'posts') {
    return `${url}/posts/${doc.slug}`
  }

  return `${url}/${doc.slug}`
}

// Events and News each bind a suggestion contract; AI agent access files suggestions, acts on the
// owner's word and reads what is published through them, never their tables (#1872, #1874)
const suggestions = { posts: postSuggestions, events: eventSuggestions }

// What an AI agent may read of each content type, as its owner declares it (#1938)
const contentForAgents = [eventsForAgents, postsForAgents, categoriesForAgents] as const

// Plugins are composed here too: several modules each bring their own options (0008)
const plugins: Plugin[] = [
  // A redirect may point at the collections in `REDIRECT_TARGETS` (#838)
  redirectsPlugin(createRedirectsOptions()),
  nestedDocsPlugin({
    collections: ['categories'],
    generateURL: (docs) => docs.reduce((url, doc) => `${url}/${doc.slug}`, ''),
  }),
  // No `collections`: Pages, Posts and Events build their own SEO tab (with an image) from the
  // plugin's fields. Listing them here added a second `meta` group without one, which reads
  // returned, so no share image or card thumbnail ever showed (#196).
  seoPlugin({
    generateTitle,
    generateURL,
  }),
  // Forms, submissions and their safeguards belong to the contact module; the sender's address
  // is confirmed through the verification module's confirmer (#183), and the thank-you goes
  // through the email sender port, bound here to Payload's transport (#1808)
  formBuilderPlugin(
    createFormBuilderOptions({ emailConfirmerFor, emailSenderFor: payloadEmailSender }),
  ),
  // Search belongs to news; it also indexes events, which the module doesn't name (0008)
  searchPlugin({ ...searchOptions, collections: ['posts', 'events'] }),
  // Agents find content and suggest drafts at /api/mcp, as agent accounts (#336), filing each
  // suggestion through the owning area's suggestion contract (#1872)
  mcpPlugin(createMcpOptions({ suggestions, contentForAgents })),
  // Runs after it: a call answers once its tool has finished, so its refreshes apply (#1853)
  mcpAnswersWhenDone(),
]

const dirname = path.dirname(fileURLToPath(import.meta.url))

// Edit locks get staff-only access after Payload has added them (#147), and the job stats
// admin-only (#274)
export default buildConfig({
  // Payload's defaults, from one place: the proxy redirects the forgot-password page (#282)
  routes: { admin: ADMIN_ROUTE },
  admin: {
    routes: { forgot: ADMIN_FORGOT_ROUTE },
    components: {
      beforeLogin: ['@/platform/payload/admin/BeforeLogin'],
      beforeDashboard: ['@/platform/payload/admin/BeforeDashboard'],
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
    user: Users.slug,
    livePreview: {
      breakpoints: [
        {
          label: 'Mobile',
          name: 'mobile',
          width: 375,
          height: 667,
        },
        {
          label: 'Tablet',
          name: 'tablet',
          width: 768,
          height: 1024,
        },
        {
          label: 'Desktop',
          name: 'desktop',
          width: 1440,
          height: 900,
        },
      ],
    },
  },
  editor: defaultLexical,
  db: sqliteAdapter({
    busyTimeout: SQLITE_BUSY_TIMEOUT_MS,
    client: {
      url: process.env.DATABASE_URI ?? 'file:./data/payload.db',
    },
  }),
  collections: [
    Pages,
    // The run log marks the runs a published item keeps (#1698): agents refresh it on each save
    withRunKeepers({ suggestions })(
      // A post's authors are named through Accounts's account reference (#1880)
      createPosts({ contentChanged, authorNames: accountNamesFor }),
    ),
    withRunKeepers({ suggestions })(createEvents({ contentChanged })),
    TeamMembers,
    createResources({ contentChanged }),
    createFaq({ contentChanged }),
    Media,
    Categories,
    Users,
    Passkeys,
    PasskeyChallenges,
    SocialLinkRequests,
    EmailConfirmations,
    AgentRuns,
    createAgentReviewItems({ suggestions }),
    AgentReviews,
    OAuthClients,
    OAuthTokens,
  ],
  cors: [getServerSideURL()].filter(Boolean),
  globals: [Header, Footer, PublishRuleSettings],
  folders: {
    // Media folders are staff-only: Payload's default would let any signed-in account create,
    // rename or delete them through the API (#140).
    collectionOverrides: [
      ({ collection }) => ({
        ...collection,
        access: {
          ...collection.access,
          read: isAdminOrEditor,
          readVersions: isAdminOrEditor,
          create: isAdminOrEditor,
          update: isAdminOrEditor,
          delete: isAdminOrEditor,
        },
      }),
    ],
  },
  // SMTP (Mailgun in production); unset → emails go to the server log
  email: emailAdapterFromEnv(),
  jobs: {
    // Payload's default lets any signed-in account run, queue or cancel jobs (#140). Editors
    // queue and cancel scheduled publishes from Admin; only admins may run the queue by hand.
    access: { cancel: isAdminOrEditorBoolean, queue: isAdminOrEditorBoolean, run: isAdminBoolean },
    // The owner's retention rules (#274, #1698), scheduled every hour, and the AI agent publisher
    // (#1976), every 15 minutes; it publishes nothing while the publish rule's switch is off
    tasks: [
      contactRetentionTask,
      confirmationRetentionTask,
      passkeyChallengeRetentionTask,
      socialLinkRetentionTask,
      createRunRetentionTask({ suggestions }),
      createPublisherTask({ suggestions, accounts: agentAccounts }),
    ],
    // Runs the retention queue (#274), scheduled publishing (#141) and the publisher's queue (#1976)
    // inside the app's one PM2 process: no separate worker
    autoRun: JOB_RUNNERS,
  },
  // Absolute links in emails (password reset). Without it Payload derives the origin from the
  // request and, behind the Caddy proxy (http upstream vs https allowlist), falls back to a
  // relative link that doesn't work in an email.
  serverURL: getServerSideURL(),
  plugins,
  secret: process.env.PAYLOAD_SECRET,
  sharp,
  graphQL: {
    // Accounts are verified only from the site's page, after the robot check (#303)
    validationRules: () => [noVerifyMutation],
  },
  typescript: {
    // Regenerate types only under `next dev`. Payload otherwise rewrites this file whenever
    // NODE_ENV isn't 'production' — including `payload migrate` in the deploy — which left the
    // server checkout dirty and can make the next deploy's `git pull` fail (#115).
    // After schema changes, run `npm run generate:types`.
    autoGenerate: process.env.NODE_ENV === 'development',
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
})
  .then(restrictEditLocks)
  .then(restrictJobStats)
