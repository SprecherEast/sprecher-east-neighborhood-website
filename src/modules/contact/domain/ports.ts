import type { ContactFormBlock } from './form'

/**
 * What Contact forms needs from its storage, bound in `server.ts` (decision 0026 §1.4 and §3.2).
 * `Stored` is the stored page block, the adapter's own shape: the core only ever sees the
 * translated `ContactFormBlock`, or null when the block has no form to show.
 */
export type ContactAdapter<Stored> = {
  toFormBlock(block: Stored): ContactFormBlock | null
}
