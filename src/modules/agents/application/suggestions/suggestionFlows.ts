import type { SuggestionFlows } from '../../domain/ports'
import { type SubmitStores, submitSuggestion } from './submitSuggestion'

/**
 * The flow AI agent access's suggest tool asks of the core, bound to one request's stores (decision
 * 0026 §3.2, #1933): the intakes of the areas' suggestion contracts, the categories' store and the
 * run log. `cms.ts` binds it; the use case's tests run it on fakes.
 */
export const suggestionFlows = (stores: SubmitStores): SuggestionFlows => ({
  submitSuggestion: (caller, request) => submitSuggestion(stores, caller, request),
})
