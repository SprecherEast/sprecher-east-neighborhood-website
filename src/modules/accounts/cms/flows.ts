import type { PayloadRequest } from 'payload'

import type { AccountCmsFlows } from '../domain/ports'

/**
 * How a hook or retention task reaches the core (decision 0026 §3.2, the owner's decision of
 * 2026-12-12 on #1809): it asks for the flows of its own request, so every read and delete stays in
 * that request's transaction and the note goes through its Payload, as Contact forms' hooks do
 * (#1881). `cms.ts` binds this to the use cases and the adapter; the hooks know only the port
 * (#1901, #1902).
 */
export type AccountFlowsFor = (req: PayloadRequest) => AccountCmsFlows
