import type { ItemId } from '@/platform/lib'

import type { Scope } from '../scopes'
import type { TokenKind } from './constants'

/*
 * Ids are the kernel's opaque `ItemId` (decision 0026 §3.2): the sign-in only hands back an id a
 * store gave, and the store translates it at its edge (#1924). `Id` stays a parameter for one
 * reader only: the stored row's mapper (`credentialRow.ts`), which still reads Payload's own
 * numbers for the MCP credential check until that check moves onto the ports (#1936).
 */

/** An AI tool an admin registered, as the sign-in rules need it. */
export type OAuthClient<Id = ItemId> = {
  /** The record's own id */
  id: Id
  /** The public name the tool is given */
  clientId: string
  name: string
  redirectUris: string[]
  enabled: boolean
  /** The agent account every token of this client acts as */
  agentId: Id
  /** What it may be given: a token carries at most these, and a change applies on the next call */
  scopes: Scope[]
  /** After this moment the client is refused, with every token it holds; null for none */
  expiresAt: Date | null
}

/**
 * A stored code, access token or refresh token: everything but the secret itself. A family is one
 * approval and everything issued from it, so a replay can end all of it at once.
 */
export type Credential<Id = ItemId> = {
  id: Id
  kind: TokenKind
  family: string
  /** Its client as it is now, so a client switched off, expired or moved is seen at once */
  client: Pick<OAuthClient<Id>, 'id' | 'clientId' | 'enabled' | 'agentId' | 'scopes' | 'expiresAt'>
  agentId: Id
  consentedBy: Id | null
  resource: string
  scope: string[]
  expiresAt: Date
  usedAt: Date | null
  revokedAt: Date | null
  redirectUri: string | null
  codeChallenge: string | null
}

/** A credential to store: what the approval gave it, and the secret, of which the store keeps only what it derives. */
export type NewCredential = {
  kind: TokenKind
  /** The secret as given to the client; the store never keeps or hands back the secret itself */
  secret: string
  family: string
  /** The client's record id (`OAuthClient.id`), not its public `clientId` */
  clientId: ItemId
  agentId: ItemId
  consentedBy: ItemId | null
  resource: string
  scope: string[]
  expiresAt: Date
  redirectUri?: string
  codeChallenge?: string
}

/** What both pages of a connection show of who is asking: the tool, and where it returns to. */
export type ClientFacts = {
  clientName: string
  /** Host and port of the address the sign-in returns to, shown so the admin can recognise it */
  redirectHost: string
}

/** The "user" the OAuth library carries from approval to token: who it acts as, and for what. */
export type Grantee = {
  agentId: ItemId
  consentedBy: ItemId | null
  resource: string
  family?: string
}

/** This site's own address (the issuer of every redirect back) and the MCP address (the audience). */
export type SiteAddresses = { origin: string; resource: string }
