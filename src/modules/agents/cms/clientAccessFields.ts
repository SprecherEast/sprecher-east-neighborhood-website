import type { Field, SelectFieldManyValidation } from 'payload'
import { select } from 'payload/shared'

import { MINIMAL_SCOPES, SCOPE_LABELS, scopeConflict, SCOPES } from '../domain/scopes'

/**
 * A custom `validate` replaces Payload's own, so Payload's select check runs first (required, known
 * options, each once); then scopes that can't be held together are refused (#2044), on every save
 * of a client or key, through the API as in Admin.
 */
const validateScopes: SelectFieldManyValidation = (value, args) => {
  const native = select(value, args)
  if (native !== true) return native
  return scopeConflict(Array.isArray(value) ? value : []) ?? true
}

/**
 * What every connected AI tool has, whether it signs in with OAuth or a key (#1499): the scopes
 * an admin gives it and an optional expiry. One definition for the OAuth clients and the MCP API
 * keys, so a change to either is made once. A new client gets read only. Scopes only narrow:
 * the agent account's own access stays the final word, and `review` is never saved with `suggest`,
 * `publish` or `runs`.
 */
export const clientAccessFields: Field[] = [
  {
    name: 'scopes',
    type: 'select',
    hasMany: true,
    required: true,
    defaultValue: [...MINIMAL_SCOPES],
    options: SCOPES.map((value) => ({ value, label: SCOPE_LABELS[value] })),
    validate: validateScopes,
    admin: {
      description:
        'What this AI agent may do. We can only narrow what its agent account allows, never widen it. A change applies on its next request.',
    },
  },
  {
    name: 'expiresAt',
    type: 'date',
    admin: {
      date: { pickerAppearance: 'dayAndTime' },
      description:
        'Optional. After this time the AI agent is refused until an admin sets a later time or leaves this empty.',
    },
  },
]
