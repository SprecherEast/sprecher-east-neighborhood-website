import type { PayloadRequest } from 'payload'

import type { ConfirmationFlows } from '../domain/ports'

/**
 * How the endpoint, the confirmer and the retention task reach this area's flows (decision 0026
 * §3.2, the owner's decision of 2026-12-12 on #1809): they ask for the flows of their own request,
 * so every read and write stays in that request's transaction. `cms.ts` binds this; they know only
 * the port.
 */
export type ConfirmationFlowsFor = (req: PayloadRequest) => ConfirmationFlows
