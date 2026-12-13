// Server-only entry: the composition root. It binds the Payload adapter's translator and exports
// the screen pages render (decision 0026 §1.4, rule L12).
import 'server-only'

import { contactAdapter } from './data/adapter'

/**
 * The stored form block as the screen draws it, or null when it has no form to show. The app shell
 * maps the page block with it, so the screen never sees the form builder's record.
 */
export const toContactFormBlock = (block: Parameters<typeof contactAdapter.toFormBlock>[0]) =>
  contactAdapter.toFormBlock(block)

export { FormBlock } from './ui/FormBlock.client'
