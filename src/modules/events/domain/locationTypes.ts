import type { EventLocationType } from '@/platform/lib'

/**
 * Where an event happens, with the label shown as its "Format". The collection's options too; the
 * values are the kernel's (`src/platform/lib/eventLocation.ts`).
 */
export const EVENT_LOCATION_TYPES = [
  { value: 'in-person', label: 'In Person' },
  { value: 'virtual', label: 'Virtual' },
  { value: 'hybrid', label: 'Hybrid' },
] as const satisfies readonly { value: EventLocationType; label: string }[]

/** The label shown for a location type, for example "In Person" for `in-person`. */
export function formatEventLocationType(locationType: EventLocationType): string {
  return EVENT_LOCATION_TYPES.find(({ value }) => value === locationType)?.label ?? locationType
}
