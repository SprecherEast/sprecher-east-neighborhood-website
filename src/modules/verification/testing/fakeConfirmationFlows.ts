import type { PayloadRequest } from 'payload'
import { vi } from 'vitest'

import type { ConfirmationFlows } from '../domain/ports'

/*
 * For the tests of the endpoint, the confirmer and the retention task (#1889): a fake of the flows
 * port, so each test proves only how its driving adapter maps what the flows answer. Every method is
 * a spy; `answers` replaces the ones a test needs. `flowsFor` records which request asked.
 */
export function fakeConfirmationFlows(answers: Partial<ConfirmationFlows> = {}) {
  const flows = {
    confirmFromLink: vi.fn<ConfirmationFlows['confirmFromLink']>(
      answers.confirmFromLink ?? (async () => ({ outcome: 'invalid' })),
    ),
    request: vi.fn<ConfirmationFlows['request']>(answers.request ?? (async () => 'sent')),
    isConfirmed: vi.fn<ConfirmationFlows['isConfirmed']>(
      answers.isConfirmed ?? (async () => false),
    ),
    deleteExpired: vi.fn<ConfirmationFlows['deleteExpired']>(
      answers.deleteExpired ?? (async () => ({ unconfirmed: 0, confirmed: 0 })),
    ),
  }
  const flowsFor = vi.fn((_req: PayloadRequest): ConfirmationFlows => flows)
  return { flows, flowsFor }
}
