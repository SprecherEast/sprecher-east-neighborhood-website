// Payload entry: the events collection, what an AI agent may read of it (#1938), the dates on events'
// timelines (#2284) and the "this week" block (#122) for payload.config.ts. Nothing here may be
// server-only, because the Payload CLI (migrations, seed) loads it outside Next.js.
export { eventsForAgents } from './cms/agentView'
export { createEvents } from './cms/events'
export { EventsThisWeekBlock } from './cms/eventsThisWeekBlock'
export { eventTimelines } from './cms/timelines'
/** @public Kept for the agent tools, which move onto it (#1872 to #1874). */
export { eventSuggestions } from './cms/suggestions'
