import type { PayloadRequest } from 'payload'

import type { DraftPictureFlows } from '../domain/draftPicturePorts'
import type { FollowUpFlows } from '../domain/followUpPorts'
import type { OwnersWordFlows } from '../domain/ownersWordPorts'
import type {
  AccessTokenFlows,
  AgentFlows,
  CredentialRevocations,
  RunUpkeep,
  SuggestionFlows,
} from '../domain/ports'
import type { ReviewFlows } from '../domain/reviewPorts'
import type { PublisherFlows, PublisherReportFlows } from '../domain/publisherPorts'

/**
 * How a tool or hook reaches the core (decision 0026 §3.2, the owner's decision of 2026-12-12 on
 * #1809; #1930): it asks for the flows of its own request, so the run log reads and writes as that
 * request's agent. `cms.ts` binds this to the use cases and the adapter; cms/ knows only the port.
 */
export type AgentFlowsFor = (req: PayloadRequest) => AgentFlows

/** A flow of the port, by name. */
export type FlowName = keyof AgentFlows

/** The flows named, of a request's: all a tool or hook given them may reach (least privilege). */
export type FlowReach<Name extends FlowName> = (req: PayloadRequest) => Pick<AgentFlows, Name>

/** Only the named flows of each request's, and nothing else of them. */
export const flowsOf =
  <Flows extends object, Name extends keyof Flows>(
    flowsFor: (req: PayloadRequest) => Flows,
    names: readonly Name[],
  ): ((req: PayloadRequest) => Pick<Flows, Name>) =>
  (req) => {
    const flows = flowsFor(req)
    const part: Partial<Pick<Flows, Name>> = {}
    for (const name of names) part[name] = flows[name]
    return part as Pick<Flows, Name>
  }

/**
 * How the run log's keeper hooks and its hourly task reach its upkeep (#1931): bound by `cms.ts` to
 * that request's run log and the areas' published reads, so the hooks and the task hold no flow of
 * their own.
 */
export type RunUpkeepFor = (req: PayloadRequest) => RunUpkeep

/** The upkeep flows named, of a request's: all a hook or the task given them may reach. */
export type UpkeepReach<Name extends keyof RunUpkeep> = (
  req: PayloadRequest,
) => Pick<RunUpkeep, Name>

/**
 * How the suggest tool reaches the core (#1933): the flow of its own request, bound by `cms.ts` to
 * that request's intakes, the categories' store and the run log.
 */
export type SuggestionFlowsFor = (req: PayloadRequest) => SuggestionFlows

/**
 * How the reviewer's two tools reach the core (#2044): the flows of their own request, bound by
 * `cms.ts` to that request's review desks' reads, run log and review log.
 */
export type ReviewFlowsFor = (req: PayloadRequest) => ReviewFlows

/**
 * How `setDraftPictures` reaches the core (#2044): the flow of its own request, bound by `cms.ts`
 * to that request's review desks' read and draft save, run log and picture library.
 */
export type DraftPictureFlowsFor = (req: PayloadRequest) => DraftPictureFlows

/**
 * How the two tools on the owner's word reach the core (#1934): the flows of their own request,
 * bound by `cms.ts` to that request's review desks' read, publish and take-back and its run log.
 */
export type OwnersWordFlowsFor = (req: PayloadRequest) => OwnersWordFlows

/** The owner's-word flows named, of a request's: all a tool given them may reach. */
export type OwnersWordReach<Name extends keyof OwnersWordFlows> = (
  req: PayloadRequest,
) => Pick<OwnersWordFlows, Name>

/**
 * How the publisher's job reaches the core (#1976): its flow on its own request, bound by `cms.ts`
 * to that request's review decisions, review desks, run log, categories, pictures, the reviewer's
 * clients and the link check.
 */
export type PublisherFlowsFor = (req: PayloadRequest) => PublisherFlows

/**
 * How a run's read reaches what the site's publisher decided of the items it filed (#1977): bound
 * by `cms.ts` to that request's review log and the site's own documents alone.
 */
export type PublisherReportFor = (req: PayloadRequest) => PublisherReportFlows

/**
 * How the MCP address's check of an access token reaches the core (#1936): bound by `cms.ts` to the
 * sign-in's stores and to Accounts' reader for that request.
 */
export type AccessTokenFlowsFor = (req: PayloadRequest) => AccessTokenFlows

/**
 * How the hooks of the OAuth collections end or delete a client's credentials (#1936): inside the
 * request of the save that asked, bound by `cms.ts` to the store's two methods for them alone.
 */
export type RevocationsFor = (req: PayloadRequest) => CredentialRevocations

/**
 * How the follow-ups list's two tools reach the core (#2284): the flows of their own request, bound
 * by `cms.ts` to that request's list and the site's own day.
 */
export type FollowUpFlowsFor = (req: PayloadRequest) => FollowUpFlows

/** The follow-ups flows named, of a request's: all a tool given them may reach. */
export type FollowUpReach<Name extends keyof FollowUpFlows> = (
  req: PayloadRequest,
) => Pick<FollowUpFlows, Name>
