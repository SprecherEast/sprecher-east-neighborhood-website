import type { ItemId } from '@/platform/lib'

import type { ContactFlows, FormEmailSettings } from '../domain/ports'

/**
 * Contact forms' flows in memory, for the hook tests (decision 0026 §3.2, #1881): the forms it
 * holds, by id. It keeps the contract in `contactContract.ts`, as the Payload adapter does.
 */
export function inMemoryContact(
  forms: Record<ItemId, Partial<FormEmailSettings>> = {},
): ContactFlows {
  return {
    async formEmailSettings(form) {
      const found = Object.hasOwn(forms, form) ? forms[form] : undefined
      if (!found) return null
      return {
        emails: (found.emails ?? []).map((setting) => ({ ...setting })),
        fields: (found.fields ?? []).map((field) => ({ ...field })),
      }
    },
  }
}
