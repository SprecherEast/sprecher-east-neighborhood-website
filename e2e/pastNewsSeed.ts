/**
 * The Past news test's posts (#1817), written into the fresh test database by `payload run` after
 * `e2e/seed.ts`, before the server starts: a page and one more of posts whose day has passed.
 */
import { getPayload } from 'payload'

import config from '../src/payload.config'
import { PAST_POST_COUNT, pastPost } from './support/pastNews'

const payload = await getPayload({ config })

for (let index = 0; index < PAST_POST_COUNT; index++) {
  await payload.create({
    collection: 'posts',
    data: pastPost(index),
    context: { disableRevalidate: true },
  })
}

process.exit(0)
