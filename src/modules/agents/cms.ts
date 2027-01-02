// Payload entry: the agent collections (runs, review items, reviews, OAuth clients and tokens), the
// publish rule's settings (#1502), the MCP plugin options (#336, #1501), built from the areas'
// suggestion contracts (#1872) with the suggest flow bound to them (#1933), and the run log's
// keeper hooks and retention task (#1698), bound to its upkeep, which reads what is published
// through the same contracts (#1874, #1931), the reviewer's tools and `setDraftPictures` bound to
// theirs (#2044), the four tools on the owner's word bound to theirs (#1934, #1935), the publisher's
// job bound to its own (#1976), the runs collection to the publisher's report (#1977), and the
// follow-ups list (#2284), its tools, its hourly job and the items' delete hooks each bound to
// their own flows, for payload.config.ts. It is Payload's composition root, as server.ts is
// Next.js's (decision 0026 §1.4, the owner's decision of 2026-12-12 on #1809): it binds the tools
// and hooks to the use cases through the area's adapter, so they know only the flows port (#1930).
// Nothing it loads may be server-only, because the Payload CLI (migrations, seed) loads it
// outside Next.js.
import { randomBytes } from 'node:crypto'

import type { PayloadRequest } from 'payload'

import { getServerSideURL } from '@/platform/lib/getURL'
import type { PublishedTimelines } from '@/platform/lib/publishedTimeline'
import { startOfToday } from '@/platform/lib/timezone'

import { type AccountReader, agentAccountsOf } from './domain/agentAccounts'
import { followUpFlows, followUpUpkeep } from './application/followUps/followUpFlows'
import { checkAccessToken } from './application/oauth/checkAccessToken'
import { ownersWordFlows } from './application/ownersWord/ownersWordFlows'
import { draftPictureFlows } from './application/pictures/draftPictureFlows'
import { publisherFlows, publisherReportFlows } from './application/publisher/publisherFlows'
import { reviewFlows } from './application/reviews/reviewFlows'
import { agentFlows } from './application/runs/agentFlows'
import { runUpkeep } from './application/runs/runUpkeep'
import { suggestionFlows } from './application/suggestions/suggestionFlows'
import type { ContentForAgents } from './cms/agentViews'
import { agentReviewItems } from './cms/agentReviewItems'
import { createAgentRuns } from './cms/agentRuns'
import {
  type AccessTokenFlowsFor,
  type AgentFlowsFor,
  type DraftPictureFlowsFor,
  flowsOf,
  type FollowUpFlowsFor,
  type OwnersWordFlowsFor,
  type PublisherFlowsFor,
  type PublisherReportFor,
  type ReviewFlowsFor,
  type RunUpkeepFor,
  type SuggestionFlowsFor,
} from './cms/flows'
import {
  createFollowUpSyncTask as followUpSyncOn,
  withFollowUps as followUpsOn,
} from './cms/followUpSync'
import { withRunKeepers as keepersOn } from './cms/keepers'
import { createMcpOptions as mcpOptions } from './cms/mcp'
import type { FindAgentUser } from './cms/oauth/authenticateBearer'
import { createOAuthClients } from './cms/oauth/oauthClients'
import { createOAuthTokens } from './cms/oauth/oauthTokens'
import { createPublisherTask as publisherOn } from './cms/publisher'
import { createRunRetentionTask as retentionOn } from './cms/runRetention'
import {
  bodyReadersOf,
  desksOf,
  intakesOf,
  publishedOf,
  publishedReadsFor,
  type SuggestionStores,
} from './cms/tools/suggestionStores'
import { agentsAdapter } from './data/adapter'

export { AgentReviews } from './cms/agentReviews'
export { FollowUps } from './cms/followUps'
export { mcpAnswersWhenDone } from './cms/mcpWholeAnswer'
export { PublishRuleSettings } from './cms/publishRuleSettings'

/** The areas' suggestion contracts, as `payload.config.ts` passes them to each part built here. */
type Contracts = { suggestions: SuggestionStores }

/**
 * Accounts' reader for one request, as `payload.config.ts` passes it to the publisher (#1929) and to
 * the check on every MCP call (#1936).
 */
type AccountsFor = (req: PayloadRequest) => AccountReader

/** The flows of one request: the use cases on that request's run log. */
const flowsFor: AgentFlowsFor = (req) => agentFlows(agentsAdapter.runLogFor(req))

/**
 * What the OAuth collections' hooks do to a client's credentials, inside the save's own request: the
 * two methods for them alone, never the sign-in's (#1936).
 */
const { revocationsFor, clientIds } = agentsAdapter

/** The AI tools an admin registered, with their public ids and revocations bound. */
export const OAuthClients = createOAuthClients({ clientIds, revocationsFor })

/** The sign-ins of those tools, with the family's revocation bound. */
export const OAuthTokens = createOAuthTokens(revocationsFor)

/**
 * The check on every MCP call with an access token (#1936): the credential store and Accounts'
 * reader, each on that request, with the time read here at each check.
 */
const accessFor =
  (accountsFor: AccountsFor): AccessTokenFlowsFor =>
  (req) => ({
    checkAccessToken: (token, resource) =>
      checkAccessToken(
        {
          credentials: agentsAdapter.oauthStores(req.payload).credentials,
          accounts: agentAccountsOf(accountsFor(req)),
        },
        token,
        resource,
        new Date(),
      ),
  })

/**
 * The run log's upkeep of one request (#1931): its use cases on that request's run log and the
 * contracts' published reads alone (`publishedOf`, #1874), never their intakes or review desks.
 */
const upkeepFor = ({ suggestions }: Contracts): RunUpkeepFor => {
  const published = publishedOf(suggestions)
  return (req) => runUpkeep(agentsAdapter.runLogFor(req), publishedReadsFor(published, req))
}

/**
 * What agents report for staff, its hook given only the check that the run is the caller's, and
 * its keeper refresh only the upkeep's `refreshKeepers`.
 */
export const createAgentReviewItems = (contracts: Contracts) =>
  agentReviewItems(
    flowsOf(flowsFor, ['mayReportOn']),
    flowsOf(upkeepFor(contracts), ['refreshKeepers']),
  )

/** Adds the run log's keeper refresh to events or posts (#1698): the upkeep's `refreshAfterItem` alone. */
export const withRunKeepers = (contracts: Contracts) =>
  keepersOn(flowsOf(upkeepFor(contracts), ['refreshAfterItem']))

/** The run log's hourly retention task: the upkeep's cleanup and its check of every mark alone. */
export const createRunRetentionTask = (contracts: Contracts) =>
  retentionOn(flowsOf(upkeepFor(contracts), ['deleteExpiredRuns', 'refreshEveryKeeper']))

/**
 * The suggest flow of one request (#1933): the intakes of the areas' suggestion contracts, never
 * their review desks (`intakesOf`), the content base's categories and the run log, each on that
 * request. Not the publish rule's settings: filing never publishes (#2040).
 */
const suggestFor =
  (suggestions: SuggestionStores): SuggestionFlowsFor =>
  (req) => {
    const intakes = intakesOf(suggestions)
    return suggestionFlows({
      runLog: agentsAdapter.runLogFor(req),
      suggestions: { posts: intakes.posts(req), events: intakes.events(req) },
      categories: agentsAdapter.categories(req.payload),
    })
  }

/**
 * The reviewer's flows of one request (#2044): the review desks' reads alone (`waiting`, `read`,
 * `markdownOf`), the run log and the review log, each on that request.
 */
const reviewFor = (suggestions: SuggestionStores): ReviewFlowsFor => {
  const desks = desksOf(suggestions, ['waiting', 'read', 'markdownOf'])
  return (req) =>
    reviewFlows(
      {
        desks: { posts: desks.posts(req), events: desks.events(req) },
        runLog: agentsAdapter.runLogFor(req),
        reviews: agentsAdapter.reviewLogFor(req),
      },
      () => new Date(),
    )
}

/** The ids of the picture blocks a flow places: random, read here so the core imports no Node. */
const newBlockId = () => randomBytes(12).toString('hex')

/**
 * The flow of `setDraftPictures` of one request (#2044): the review desks' read and draft save
 * alone, the run log and the approved picture library, each on that request.
 */
const draftPicturesFor = (suggestions: SuggestionStores): DraftPictureFlowsFor => {
  const desks = desksOf(suggestions, ['read', 'saveDraft'])
  return (req) =>
    draftPictureFlows(
      {
        desks: { posts: desks.posts(req), events: desks.events(req) },
        runLog: agentsAdapter.runLogFor(req),
        library: agentsAdapter.pictureLibraryFor(req),
      },
      () => new Date(),
      newBlockId,
    )
}

/**
 * The flows of the four tools on the owner's word of one request (#1934, #1935), each on its own
 * stores: publishing on the review desks' read and publish and the run log; taking back on the
 * desks' read and take-back alone; a revision on the desks' read and draft save and the areas' body
 * readers; pictures on the desks' read and draft save, the approved picture library and the
 * categories. None gets an intake, and only publishing gets the run log. The time and the ids of
 * placed picture blocks are read here.
 */
const ownersWordFor = (suggestions: SuggestionStores): OwnersWordFlowsFor => {
  const publishing = desksOf(suggestions, ['read', 'publish'])
  const takingBack = desksOf(suggestions, ['read', 'takeBack'])
  const saving = desksOf(suggestions, ['read', 'saveDraft'])
  const bodies = bodyReadersOf(suggestions)
  return (req) => {
    const drafts = { posts: saving.posts(req), events: saving.events(req) }
    return ownersWordFlows(
      {
        publish: {
          desks: { posts: publishing.posts(req), events: publishing.events(req) },
          runLog: agentsAdapter.runLogFor(req),
        },
        takeBack: { desks: { posts: takingBack.posts(req), events: takingBack.events(req) } },
        revise: { desks: drafts, bodies: { posts: bodies.posts(req), events: bodies.events(req) } },
        pictures: {
          desks: drafts,
          library: agentsAdapter.pictureLibraryFor(req),
          categories: agentsAdapter.categories(req.payload),
        },
      },
      () => new Date(),
      newBlockId,
    )
  }
}

/** The moment and the site's own day, read at each call. */
const siteClock = () => ({ now: new Date(), today: startOfToday().slice(0, 10) })

/** The follow-ups list's two tools' flows of one request (#2284), on that request's list alone. */
const followUpsFor: FollowUpFlowsFor = (req) =>
  followUpFlows(agentsAdapter.followUpsFor(req), siteClock)

/**
 * The follow-ups list's upkeep of one request: that request's list and the timelines each area
 * gives of its own published items, at the site's public address.
 */
const followUpUpkeepFor =
  (timelines: readonly PublishedTimelines<PayloadRequest>[]) => (req: PayloadRequest) =>
    followUpUpkeep(
      agentsAdapter.followUpsFor(req),
      timelines.map((read) => () => read(req)),
      getServerSideURL(),
      siteClock,
    )

/** The hourly job that matches the list to the published timelines: that flow alone. */
export const createFollowUpSyncTask = (timelines: readonly PublishedTimelines<PayloadRequest>[]) =>
  followUpSyncOn(flowsOf(followUpUpkeepFor(timelines), ['syncTimelines']))

/** Removes a deleted post's, event's or page's follow-ups (#2284); it reads no timeline. */
export const withFollowUps = followUpsOn(flowsOf(followUpUpkeepFor([]), ['followUpsOf', 'forget']))

/** What `payload.config.ts` hands the MCP plugin's options from the other areas. */
type McpParts = Contracts & {
  contentForAgents: ContentForAgents
  agentAccounts: AccountsFor
  findAgentUser: FindAgentUser
}

/**
 * The MCP plugin's options, with the tools bound to this area's flows, what an agent may read of
 * other owners' content as each declares it (#1938), and the check of an access token bound to
 * Accounts' two reads of the account it acts as (#1936).
 */
export const createMcpOptions = ({
  suggestions,
  contentForAgents,
  agentAccounts,
  findAgentUser,
}: McpParts) =>
  mcpOptions({
    contentForAgents,
    accessFor: accessFor(agentAccounts),
    findAgentUser,
    flowsFor,
    suggestFor: suggestFor(suggestions),
    reviewFor: reviewFor(suggestions),
    draftPicturesFor: draftPicturesFor(suggestions),
    ownersWordFor: ownersWordFor(suggestions),
    followUpsFor,
  })

/**
 * The publisher's flows of one request (#1976): the review desks' read, Markdown writer, publish,
 * draft save and take-back (for the live check, #1977) alone, the review log's decisions, the run
 * log's owner read, the categories, the approved pictures, the reviewer's clients, whether its
 * account is still an agent's (asked of Accounts' reader, #1929),
 * the publish rule's settings, the site's own documents at its public address and the link check,
 * with the time and the site's own day read here.
 */
const publisherFor = (
  suggestions: SuggestionStores,
  accountsFor: AccountsFor,
): PublisherFlowsFor => {
  const desks = desksOf(suggestions, [
    'read',
    'markdownOf',
    'publish',
    'confirmLive',
    'saveDraft',
    'takeBack',
  ])
  return (req) =>
    publisherFlows(
      {
        settings: agentsAdapter.publishRuleSettings(req.payload),
        reviews: agentsAdapter.reviewDecisionsFor(req),
        reviewers: agentsAdapter.reviewerClients(req.payload),
        accounts: agentAccountsOf(accountsFor(req)),
        desks: { posts: desks.posts(req), events: desks.events(req) },
        runLog: agentsAdapter.runLogFor(req),
        categories: agentsAdapter.categories(req.payload),
        pictures: agentsAdapter.approvedPicturesFor(req),
        site: agentsAdapter.siteDocuments(req.payload, getServerSideURL()),
        links: agentsAdapter.linkCheck(),
      },
      siteClock,
    )
}

/** The publisher's job (#1976): one pass every 15 minutes on its own queue. */
export const createPublisherTask = ({
  suggestions,
  accounts,
}: Contracts & { accounts: AccountsFor }) => publisherOn(publisherFor(suggestions, accounts))

/**
 * What the publisher decided of a run's items, for that run's read (#1977): the review log's
 * settled reviews of a run and the site's own documents at its public address alone.
 */
const publisherReportFor: PublisherReportFor = (req) => {
  const reviews = agentsAdapter.reviewDecisionsFor(req)
  return publisherReportFlows({
    reviews: { settledOfRun: (run) => reviews.settledOfRun(run) },
    site: agentsAdapter.siteDocuments(req.payload, getServerSideURL()),
  })
}

/** The run history, with what the publisher decided of each run's items (#1977). */
export const AgentRuns = createAgentRuns(publisherReportFor)
