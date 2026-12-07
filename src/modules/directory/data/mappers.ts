import 'server-only'

import type { Faq, Resource } from '@/payload-types'
import { toImageRef } from '@/platform/payload/imageRef'
import { toRichTextValue } from '@/platform/payload/richTextValue'

import type { FaqEntry, ResourceSummary } from '../domain/types'

/** A published FAQ document as the FAQ page shows it; the answer is carried as rich text. */
export function toFaqEntry(doc: Pick<Faq, 'id' | 'question' | 'answer' | 'category'>): FaqEntry {
  return {
    id: doc.id,
    question: doc.question,
    answer: toRichTextValue(doc.answer),
    category: doc.category ?? null,
  }
}

/** The fields `toResourceSummary` reads; the query selects exactly these. */
type ResourceDoc = Pick<
  Resource,
  | 'id'
  | 'title'
  | 'description'
  | 'url'
  | 'phone'
  | 'category'
  | 'photo'
  | 'photoCredit'
  | 'photoSourceUrl'
  | 'links'
>

/** A published resource as its card shows it, with its portrait as our own image once loaded. */
export function toResourceSummary(doc: ResourceDoc): ResourceSummary {
  return {
    id: doc.id,
    title: doc.title,
    description: doc.description,
    url: doc.url,
    phone: doc.phone,
    category: doc.category,
    photo: toImageRef(doc.photo),
    photoCredit: doc.photoCredit,
    photoSourceUrl: doc.photoSourceUrl,
    links: doc.links,
  }
}
