import { describeEventStoreContract, type EventStoreHarness } from './eventStoreContract'
import { fakeEvent, inMemoryEventStore } from './inMemoryEventStore'

/**
 * The in-memory fake against the Events read port's contract. It holds only what a visitor may
 * see, so a hidden event is simply never put in it; ids follow the order events are given in.
 */
const harness: EventStoreHarness = {
  async seed({ events, categories = [] }) {
    const categoryIds = Object.fromEntries(categories.map(({ key }, index) => [key, index + 1]))
    const eventIds = Object.fromEntries(events.map(({ slug }, index) => [slug, index + 1]))
    const store = inMemoryEventStore({
      categories: categories.map(({ key, title }) => ({
        id: categoryIds[key] ?? 0,
        slug: key,
        title,
      })),
      events: events
        .filter(({ hidden }) => !hidden)
        .map(({ slug, date, cancelled = false, officialBody = null, categories: keys = [] }) =>
          fakeEvent({
            id: eventIds[slug] ?? 0,
            slug,
            date,
            cancelled,
            officialBody,
            categories: categories
              .filter(({ key }) => keys.includes(key))
              .map(({ key, title }) => ({ id: categoryIds[key] ?? 0, title })),
          }),
        ),
    })
    return { store, eventIds, categoryIds }
  },
}

describeEventStoreContract('the in-memory fake', async () => harness)
