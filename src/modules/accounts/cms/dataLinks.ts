/*
 * The data links Accounts declares (decision 0026 rule D2, §3.2, #1880): the relation fields of
 * other owners' content types that may point at accounts, one row each: the content type holding
 * the field (`from`), its path as the data model names it (`field`) and Accounts's type (`to`).
 * What such a link stands for is Accounts's `AccountReference` (`domain/accountReference.ts`,
 * exported from `index.ts`): an account's id, its name and whether it is an agent's, and nothing else of a private account. The
 * map scan reads the list as written text, so it stays plain string literals.
 */
export const DATA_LINKS = [
  // A post's authors, whose names News shows through the account reference (`payload.config.ts`)
  { from: 'posts', field: 'authors', to: 'users' },
  // The agent account a run, a report, an OAuth client and a token act as, and who approved the
  // token (AI agent access, #1928)
  { from: 'agent-runs', field: 'agent', to: 'users' },
  { from: 'agent-review-items', field: 'agent', to: 'users' },
  { from: 'oauth-clients', field: 'agent', to: 'users' },
  { from: 'oauth-tokens', field: 'agent', to: 'users' },
  { from: 'oauth-tokens', field: 'consentedBy', to: 'users' },
  // The agent account that reviewed a waiting draft (the review log, #2043)
  { from: 'agent-reviews', field: 'reviewer', to: 'users' },
  // The account an API key acts as: the MCP plugin's own collection
  { from: 'payload-mcp-api-keys', field: 'user', to: 'users' },
] as const
