import type { MCPPluginConfig } from '@payloadcms/plugin-mcp'

import {
  AREA_TOOLS,
  callsRefusedTool,
  type Credential,
  grantsOperation,
  grantsTool,
  ITEM_KINDS,
  OPERATIONS,
} from '../domain/scopes'

/**
 * The scopes in the MCP plugin's own shape (#1937): the boxes it reads to decide what to offer. A
 * collection's operations sit under its camel-cased slug, and the custom tools under one key.
 * What each scope grants is the domain's (`domain/scopes.ts`); this file only translates it.
 */

/** The plugin's key for its custom tools' boxes. */
export const TOOL_ACCESS_KEY = 'payload-mcp-tool'

/** The access boxes as the plugin reads them: a collection's operations, and the custom tools. */
export type Access = Record<string, Record<string, boolean>>

/** Payload's own name for a slug in an API key's boxes: `agent-runs` becomes `agentRuns`. */
const camel = (slug: string) =>
  slug.replace(/[-_\s]+(.)?/g, (_, chr: string) => (chr ? chr.toUpperCase() : ''))

const ALL = { find: true, create: true, update: true, delete: true }

/**
 * What an OAuth token may reach: everything the plugin's options offer an agent. That is what an
 * API key with every box ticked reaches, plus `publishItem` and `unpublishItem`, which publish on
 * the owner's word (#1659), and `setPictures`, which puts library pictures on a held suggestion
 * (#1671), and `draftRevision`, which drafts a revision of a live item (#1488); `narrowAccess`
 * offers all four under `publish` to an OAuth credential only, never to a key. The client's scopes
 * narrow this ceiling (#1499), and the agent account's collection access still decides what each
 * tool can do.
 */
export function accessFromOptions(options: MCPPluginConfig): Record<string, unknown> {
  const collections = Object.entries(options.collections ?? {}).map(([slug, config]) => [
    camel(slug),
    config.enabled === true ? ALL : config.enabled,
  ])
  const tools = (options.mcp?.tools ?? []).map((tool) => [camel(tool.name), true])
  return { ...Object.fromEntries(collections), [TOOL_ACCESS_KEY]: Object.fromEntries(tools) }
}

const ticked = (box: unknown, name: string): boolean =>
  typeof box === 'object' && box !== null && (box as Record<string, unknown>)[name] === true

/**
 * What a client may do: every box the ceiling ticks that one of the scopes grants, and nothing
 * else, with each box written out so no leftover setting decides anything. A scope the domain
 * does not know grants nothing, and an API key never gets the tools that act on the owner's word.
 */
export function narrowAccess(
  ceiling: Record<string, unknown>,
  scopes: readonly string[],
  credential: Credential = 'key',
): Access {
  const access: Access = {}
  for (const kind of ITEM_KINDS) {
    const box = camel(kind)
    access[box] = Object.fromEntries(
      OPERATIONS.map((op) => [op, ticked(ceiling[box], op) && grantsOperation(scopes, kind, op)]),
    )
  }
  access[TOOL_ACCESS_KEY] = Object.fromEntries(
    AREA_TOOLS.map((tool) => [
      tool,
      ticked(ceiling[TOOL_ACCESS_KEY], tool) &&
        grantsTool(scopes, tool) &&
        !callsRefusedTool([tool], credential),
    ]),
  )
  return access
}
