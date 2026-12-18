import type {
  Access,
  CollectionBeforeChangeHook,
  CollectionConfig,
  Field,
  TextField,
} from 'payload'

import { hasAdmin, hasAgent, isAdmin } from '@/platform/payload/roles'

import {
  AGENT_REVIEW_ITEMS,
  AGENT_RUNS,
  FETCH_USED,
  RUN_IDENTITY,
  RUN_REPORT_MAX_LENGTH,
  RUN_STATUSES,
  SOURCE_CHECK_STATUSES,
} from '../domain/runs'
import { AGENT_REVIEWS } from '../domain/review'
import { readsEveryRun } from '../domain/scopes'
import { SUGGESTION_CAPS as CAPS } from '../domain/suggestion'
import type { PublisherReportFor } from './flows'
import { publisherDecisionsField } from './publisherDecisions'
import { scopesOfRequest } from './scopes'

/**
 * The run history of the neighborhood agents (#336, #255): one document per run, with the fields
 * of `intelligence/schemas/agent-run.schema.json` (#344), and the review items `reportItem` adds
 * (stored in their own collection, `AGENT_REVIEW_ITEMS`, so two reports never overwrite each other).
 */

/** Admins and agents start runs. */
const isAdminOrAgent: Access = ({ req: { user } }) => hasAdmin(user) || hasAgent(user)

/** Admins see every run; an agent only its own, which is how it resumes from its cursors. */
const adminOrOwnRuns: Access = ({ req: { user } }) => {
  if (hasAdmin(user)) return true
  if (user && hasAgent(user)) return { agent: { equals: user.id } }
  return false
}

/**
 * Reading adds one case to that (#1698): an agent whose credential holds the `runs` scope reads
 * every agent's runs, so a trusted client (the owner's own AI tool) can read a scheduled run's
 * report from another session. The scope is recorded on the request by `applyScopes`, never sent
 * by the caller, and writes still reach only the agent's own runs.
 */
const adminOwnOrEveryRun: Access = (args) => {
  const { user } = args.req
  if (user && hasAgent(user) && readsEveryRun(scopesOfRequest(args.req))) return true
  return adminOrOwnRuns(args)
}

/**
 * The run's agent is whoever created it, set by the server and never changed afterwards. Its
 * identity (`RUN_IDENTITY`: run id, agent name, pipeline version, commit, start) is written once:
 * an agent's later updates keep the stored values, so a run log can't be rewritten after the fact.
 */
const recordRunAgent: CollectionBeforeChangeHook = ({ data, operation, originalDoc, req }) => {
  if (operation === 'create') {
    return { ...data, agent: hasAgent(req.user) ? req.user?.id : (data.agent ?? null) }
  }
  const kept = hasAdmin(req.user)
    ? {}
    : Object.fromEntries(RUN_IDENTITY.map((field) => [field, originalDoc?.[field]]))
  return { ...data, ...kept, agent: originalDoc?.agent ?? null }
}

/** Worked out by the server from the retention rule (`application/runs/keepers.ts`): no one writes it, admins included. */
const markedByServer = { create: () => false, update: () => false }

const COMMIT = /^[a-f0-9]{40}$/
const SOURCE_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/
const DAY_AND_TIME = { date: { pickerAppearance: 'dayAndTime' } } as const

const text = (name: string, maxLength: number, required = false): TextField => ({
  name,
  type: 'text',
  maxLength,
  required,
})
const matching = (field: TextField, pattern: RegExp, message: string): TextField => ({
  ...field,
  validate: (value: unknown) =>
    value === null || value === undefined || (typeof value === 'string' && pattern.test(value))
      ? true
      : message,
})
const count = (name: string): Field => ({ name, type: 'number', min: 0, defaultValue: 0 })

/**
 * The collection, with what the site's publisher decided of each run's items (#1977) read through
 * `reportFor`, which `cms.ts` binds.
 */
export const createAgentRuns = (reportFor: PublisherReportFor): CollectionConfig => ({
  slug: AGENT_RUNS,
  access: {
    create: isAdminOrAgent,
    read: adminOwnOrEveryRun,
    update: adminOrOwnRuns,
    delete: isAdmin,
  },
  admin: {
    group: 'Agents',
    useAsTitle: 'runId',
    defaultColumns: ['runId', 'agentName', 'status', 'startedAt', 'isKeeper', 'counts.proposed'],
    description: 'What each neighborhood agent run checked, suggested and asks editors to review.',
  },
  defaultSort: '-startedAt',
  hooks: { beforeChange: [recordRunAgent] },
  fields: [
    {
      name: 'agent',
      type: 'relationship',
      relationTo: 'users',
      index: true,
      admin: { readOnly: true, position: 'sidebar', description: 'Set from the API key.' },
    },
    { ...text('runId', CAPS.runId, true), unique: true, index: true },
    text('agentName', 100, true),
    { name: 'pipelineVersion', type: 'number', min: 1, required: true },
    matching(text('repoCommit', 40, true), COMMIT, 'A full git commit hash (40 hex).'),
    { name: 'startedAt', type: 'date', required: true, admin: DAY_AND_TIME },
    { name: 'finishedAt', type: 'date', admin: DAY_AND_TIME },
    { name: 'status', type: 'select', required: true, options: [...RUN_STATUSES] },
    {
      name: 'sourcesChecked',
      type: 'array',
      maxRows: 200,
      fields: [
        matching(text('sourceId', 100, true), SOURCE_ID, 'A source id from the registry.'),
        { name: 'fetchStrategy', type: 'select', required: true, options: [...FETCH_USED] },
        text('cursor', 300),
        { name: 'status', type: 'select', required: true, options: [...SOURCE_CHECK_STATUSES] },
        text('error', 500),
      ],
    },
    {
      name: 'counts',
      type: 'group',
      fields: [
        'seen',
        'proposed',
        'updates',
        'rejected',
        'duplicates',
        'needsReview',
        'deferred',
      ].map(count),
    },
    { name: 'errors', type: 'text', hasMany: true, maxRows: 50, maxLength: 500 },
    {
      name: 'cost',
      type: 'group',
      fields: [
        count('inputTokens'),
        count('outputTokens'),
        { name: 'usd', type: 'number', min: 0, admin: { description: 'In US dollars.' } },
      ],
    },
    {
      // The run's full end-of-run report in Markdown, written by the run's own agent (#1698)
      name: 'report',
      type: 'textarea',
      maxLength: RUN_REPORT_MAX_LENGTH,
      admin: {
        description:
          'The run’s full report in Markdown, as its agent wrote it. Kept 90 days, or for good ' +
          'when something it led to is published.',
      },
    },
    publisherDecisionsField(reportFor),
    {
      // A keeper is a run the retention rule keeps for good: a published item points to it
      name: 'isKeeper',
      type: 'checkbox',
      label: 'Keeper',
      defaultValue: false,
      index: true,
      access: markedByServer,
      admin: {
        readOnly: true,
        position: 'sidebar',
        description: 'Kept for good: a published item points to this run. Set by the site.',
      },
    },
    {
      name: 'keptFor',
      type: 'textarea',
      label: 'Published items it led to',
      access: markedByServer,
      admin: { readOnly: true, position: 'sidebar', condition: (data) => Boolean(data?.isKeeper) },
    },
    {
      name: 'reviewItems',
      type: 'join',
      collection: AGENT_REVIEW_ITEMS,
      on: 'run',
      admin: { description: 'What the agent asked an editor to look at during this run.' },
    },
    {
      // Staff only: agents read no review (`cms/agentReviews.ts`), and no run view lists it
      name: 'reviews',
      type: 'join',
      collection: AGENT_REVIEWS,
      on: 'filingRun',
      admin: { description: 'What a separate AI agent judged of the drafts this run filed.' },
    },
  ],
  timestamps: true,
})
