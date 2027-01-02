/**
 * The timeline test's post and event (#2291), written into the fresh test database by `payload run`
 * after `e2e/seed.ts`, before the server starts.
 */
import { getPayload } from 'payload'

import config from '../src/payload.config'
import { timelineEvent, timelinePost } from './support/timelineMarks'

const payload = await getPayload({ config })
const context = { disableRevalidate: true }

await payload.create({ collection: 'posts', data: timelinePost(), context })
await payload.create({ collection: 'events', data: timelineEvent(), context })

process.exit(0)
