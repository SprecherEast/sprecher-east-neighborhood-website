// The checks of the restore drill (#1984): run by ops/restore-drill.sh against the scratch copy of the site it started
// from the newest daily archive, on a loopback-only port. Not a test file.
//
// Usage: node ops/restore-drill-check.mjs <origin> <build ID> <the archive's media folder>
//
// 1. Waits until the scratch app answers /api/version with the build it was started from (RESTORE_DRILL_UP_SECONDS).
// 2. The home page, the admin sign-in page, the newest published post and event (their own pages) answer 200.
// 3. Every media record in the restored database has its file in the archive, at the size the record gives, and the
//    scratch site serves one of them, at /api/media/file/<name>, with exactly the archive's bytes.
//
// It prints numbers and fixed words only, never a title, a slug, a file name or an error from the app: the deploy log
// is public, and a backup holds residents' data. One line on success (exit 0), one fixed reason on failure (exit 1).
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const [origin, buildId, mediaDir] = process.argv.slice(2)
if (!origin || !buildId || !mediaDir) {
  console.error('usage: node ops/restore-drill-check.mjs <origin> <build ID> <media folder>')
  process.exit(2)
}
const upSeconds = Number(process.env.RESTORE_DRILL_UP_SECONDS || 120)

class DrillFailure extends Error {}
const fail = (reason) => {
  throw new DrillFailure(reason)
}

async function get(pathname) {
  const response = await fetch(new URL(pathname, origin), {
    redirect: 'manual',
    signal: AbortSignal.timeout(60_000),
  })
  return {
    status: response.status,
    cache: response.headers.get('x-nextjs-cache'),
    body: Buffer.from(await response.arrayBuffer()),
  }
}

async function json(pathname, what) {
  const { status, body } = await get(pathname)
  if (status !== 200) fail(`the ${what} list answered ${status}`)
  try {
    return JSON.parse(body.toString('utf8'))
  } catch {
    return fail(`the ${what} list is not JSON`)
  }
}

async function waitUntilUp() {
  const deadline = Date.now() + upSeconds * 1000
  while (Date.now() < deadline) {
    try {
      const { status, body } = await get('/api/version')
      if (status === 200 && JSON.parse(body.toString('utf8')).buildId === buildId) return
    } catch {
      // not answering yet
    }
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  fail(`the restored site did not answer with its build within ${upSeconds} s`)
}

// A page must be rendered from the restored database, not answered from a copy Next.js saved earlier.
async function page(pathname, what) {
  const { status, cache } = await get(pathname)
  if (status !== 200) fail(`${what} answered ${status}`)
  if (cache === 'HIT' || cache === 'STALE')
    fail(`${what} came from a saved copy, not the restored database`)
}

// The newest published document of a collection, and how many there are. Anonymous reads see published ones only;
// the filter says so too.
async function newest(collection, what) {
  const query = new URLSearchParams({
    limit: '1',
    depth: '0',
    sort: '-createdAt',
    'where[_status][equals]': 'published',
  })
  const data = await json(`/api/${collection}?${query}`, what)
  const doc = data?.docs?.[0]
  if (!doc || typeof doc.slug !== 'string' || !doc.slug) fail(`the backup has no published ${what}`)
  return { slug: doc.slug, total: Number(data.totalDocs) || 0 }
}

// A name from a media record, kept inside the media folder: no folder part, no dot-dot.
const inside = (name) =>
  typeof name === 'string' && name && path.basename(name) === name && name !== '..' && name !== '.'
    ? path.join(mediaDir, name)
    : null

async function media() {
  const data = await json('/api/media?pagination=false&depth=0', 'media')
  const docs = Array.isArray(data?.docs) ? data.docs : fail('the media list has no records')
  let files = 0
  let present = 0
  let served = null
  for (const doc of docs) {
    const names = [
      [doc.filename, doc.filesize],
      ...Object.values(doc.sizes ?? {}).map((size) => [size?.filename, size?.filesize]),
    ].filter(([name]) => name)
    for (const [name, size] of names) {
      files++
      const file = inside(name)
      if (!file || !existsSync(file)) continue
      if (typeof size === 'number' && statSync(file).size !== size) continue
      present++
      // Served through Payload's own file route on the scratch app, by the record's name: the record's url is absolute
      // (it starts with the site's public address, NEXT_PUBLIC_SERVER_URL), which would leave the loopback copy.
      if (!served && name === doc.filename)
        served = { url: `/api/media/file/${encodeURIComponent(name)}`, file }
    }
  }
  if (present !== files)
    fail(`${files - present} of ${files} media files are missing from the backup or differ in size`)
  if (docs.length && !served) fail('no media record has its file in the backup')
  let servedMatches = 'no media to serve'
  if (served) {
    const { status, body } = await get(served.url)
    if (status !== 200) fail(`a media file answered ${status}`)
    const sha = (buffer) => createHash('sha256').update(buffer).digest('hex')
    if (sha(body) !== sha(readFileSync(served.file)))
      fail('a media file the site serves differs from the one in the backup')
    servedMatches = 'a served media file matches the backup byte for byte'
  }
  return { records: docs.length, files, servedMatches }
}

try {
  await waitUntilUp()
  await page('/', 'the home page')
  await page('/admin/login', 'the admin sign-in page')
  const post = await newest('posts', 'post')
  await page(`/posts/${encodeURIComponent(post.slug)}`, 'the newest post')
  const event = await newest('events', 'event')
  await page(`/events/${encodeURIComponent(event.slug)}`, 'the newest event')
  const m = await media()
  console.log(
    `restore drill checks passed: home, admin sign-in, newest post and event pages answered 200; ` +
      `${post.total} posts and ${event.total} events published; ` +
      `${m.files} media files for ${m.records} records, all in the backup; ${m.servedMatches}`,
  )
} catch (error) {
  // A failure of our own is a fixed sentence; anything else (a network error, a thrown value from a library) is never
  // printed, since it could carry a value from the app.
  console.log(
    `restore drill check failed: ${error instanceof DrillFailure ? error.message : 'an unexpected error (details are not shown, as the log is public)'}`,
  )
  process.exit(1)
}
