import type { PayloadRequest } from 'payload'

import type { ContactFlows } from '../domain/ports'

/**
 * How a hook reaches the core (decision 0026 §3.2, the owner's decision of 2026-12-12 on #1809): it
 * asks for the flows of its own request, so every read and write stays in that request's
 * transaction. `cms.ts` binds this to the adapter; the hooks know only the port.
 */
export type ContactFlowsFor = (req: PayloadRequest) => ContactFlows
