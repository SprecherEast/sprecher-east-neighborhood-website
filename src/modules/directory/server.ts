// Server-only entry: the reads pages call, and the components pages render.
import 'server-only'

import { directoryAdapter } from './data/adapter'

// Both pages are plain lists, so the store's reads are bound here with no use case (decision 0016).
const { directory } = directoryAdapter

/** Every FAQ entry a visitor may see, lowest `order` first. */
export const findFaqEntries = () => directory.listFaqEntries()

/** Every resource a visitor may see, lowest `order` first. */
export const findResources = () => directory.listResources()

export { FaqList } from './ui/FaqList'
export { faqJsonLd } from './ui/faqJsonLd'
export { ResourceCard } from './ui/ResourceCard'
