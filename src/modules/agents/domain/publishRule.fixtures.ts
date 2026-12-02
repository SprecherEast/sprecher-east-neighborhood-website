import { decidePublish, type PublishFacts } from './publishRule'
import { SAFETY_DEFINITION } from './publishRule.generated'

/** A complete routine judgment and a new item that meets every condition, for the rule's tests. */

export const ROUTINE = {
  verdict: 'routine',
  reason: 'A holiday change to the trash collection day; no harm or danger.',
  definition: SAFETY_DEFINITION.version,
  stages: [
    { stage: 'verify', verdict: 'routine', reason: 'The City page lists the new day.' },
    { stage: 'curate', verdict: 'routine', reason: 'A practical reminder.' },
  ],
  topics: [],
  flags: [],
}

export const FACTS: PublishFacts = {
  scopes: ['read', 'suggest', 'publish'],
  switchOn: true,
  isNew: true,
  collection: 'posts',
  categories: ['trash-recycling'],
  allowedCategories: ['trash-recycling', 'library'],
  sourceName: 'City of Madison Streets Division',
  sourceUrl: 'https://www.cityofmadison.com/streets/trash-recycling/holiday',
  externalId: 'city-streets-holiday-collection:2026-12-25',
  judgment: ROUTINE,
}

/** The decision for `FACTS` with `change` applied. */
export const decide = (change: Partial<PublishFacts>) => decidePublish({ ...FACTS, ...change })
