/**
 * A `YYYY-MM-DD` day as Payload's own day-only picker stores it: noon UTC, so the admin panel, which
 * draws it in the browser's time zone, shows that day and not the one before.
 */
export const toStoredDay = (day: string): string => `${day}T12:00:00.000Z`
