import type { PayloadRequest } from 'payload'

import type { AccountHookFlows } from '../domain/ports'

/**
 * How a hook reaches the core (decision 0026 §3.2, the owner's decision of 2026-12-12 on #1809):
 * it asks for the flows of its own request, so every read stays in that request's transaction and
 * the note goes through its Payload, as Contact forms' hooks do (#1881). `cms.ts` binds this to the
 * use cases and the adapter; the hooks know only the port (#1901).
 */
export type AccountFlowsFor = (req: PayloadRequest) => AccountHookFlows
