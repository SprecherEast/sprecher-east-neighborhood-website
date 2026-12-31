import { describeEventStoreContract, type EventStoreHarness } from './eventStoreContract'
import { fakeEvent, inMemoryEventStore } from './inMemoryEventStore'

/**
 * The in-memory fake against the Events read port's contract. It holds only what a visitor may
 * see, so a hidden event is simply never put in it; ids follow the order events are given in.
 */
const harness: EventStoreHarness = {
  async seed({ events, categories = [] }) {
    const categoryIds = Object.fromEntries(
      categories.map(({ key }, index) => [key, String(index + 1)]),
    )
    const eventIds = Object.fromEntries(events.map(({ slug }, index) => [slug, String(index + 1)]))
    const held = events
      .filter(({ hidden }) => !hidden)
      .map(({ slug, date, cancelled = false, officialBody = null, categories: keys = [] }) =>
        fakeEvent({
          id: eventIds[slug] ?? '',
          slug,
          date,
          cancelled,
          officialBody,
          categories: categories
            .filter(({ key }) => keys.includes(key))
            .map(({ key, title }) => ({ id: categoryIds[key] ?? '', title })),
        }),
      )
    return {
      store: inMemoryEventStore({ events: held }),
      eventIds,
      categoryIds,
      async remove(slug) {
        const index = held.findIndex((event) => event.slug === slug)
        if (index >= 0) held.splice(index, 1)
      },
    }
  },
}

describeEventStoreContract('the in-memory fake', async () => harness)
