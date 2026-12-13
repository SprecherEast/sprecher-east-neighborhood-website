import 'server-only'

import { isAddressSegment } from '@/platform/lib'
import { documentHref } from '@/platform/payload/documentHref'

import { getDocumentById } from '../data/documents'
import { listRedirects } from '../data/redirects'

/**
 * Where a request for `url` goes, from the redirects editors set: the custom URL, or the address
 * of the page, post or event it points at. `null` when no redirect starts at `url`, when its
 * target isn't published, so a redirect never reveals a draft, when the target is the address asked for, or when the target's slug isn't one
 * safe part of an address, so a redirect to an item never leads off the site (#838).
 */
export async function getRedirectTarget(url: string): Promise<string | null> {
  const redirects = await listRedirects()
  const redirect = redirects.find(({ from }) => from === url)
  if (!redirect) return null

  if (redirect.to?.type === 'custom') return redirect.to.url ?? null

  const reference = redirect.to?.type === 'reference' ? redirect.to.reference : undefined
  if (!reference) return null

  // An unpopulated reference is an ID: look it up as a visitor would (null for a draft)
  const target =
    typeof reference.value === 'number'
      ? await getDocumentById(reference.relationTo, reference.value)
      : reference.value

  if (!isAddressSegment(target?.slug)) return null
  const href = documentHref(reference.relationTo, target.slug)
  // A redirect that starts at its own target's address would loop
  return href === url ? null : href
}
