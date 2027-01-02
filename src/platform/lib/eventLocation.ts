/**
 * How people take part in an event, by the values the events store keeps (#2256). Defined once here
 * because two areas need them: Events shows them and AI agent access accepts them.
 */
export const EVENT_LOCATION_VALUES = ['in-person', 'virtual', 'hybrid'] as const

export type EventLocationType = (typeof EVENT_LOCATION_VALUES)[number]

/** The stored value as one of these, or `null` for none or anything else. */
export const toEventLocationType = (value: unknown): EventLocationType | null =>
  EVENT_LOCATION_VALUES.find((known) => known === value) ?? null
