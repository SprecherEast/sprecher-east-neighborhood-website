import type { ItemId } from '@/platform/lib'

import {
  isOnSite,
  type ItemLinks,
  linksOf,
  PUBLISHER_HOLD,
  siteAddress,
} from '../../domain/autoPublish'
import type { LivePage } from '../../domain/liveCheck'
import type { PendingReview } from '../../domain/publisherPorts'
import type { Item, PublisherStores } from './publisherStores'

/** Every address the item links to: its text's, its registration link and its source link. */
export const linksOfItem = ({ draft, provenance }: Item): ItemLinks =>
  linksOf(draft.body, draft.registrationUrl, provenance.sourceUrl)

/**
 * Where an event or post of the site is live (#1977): its address on the site's public origin;
 * `not-published` when it is not published now; or `no-address` when the site's own address can't
 * make a web address of its path, which is the site's trouble, never the item's.
 */
export async function livePageOf(
  site: PublisherStores['site'],
  collection: PendingReview['collection'],
  id: ItemId,
): Promise<LivePage> {
  const path = await site.itemPath(collection, id)
  if (path === null) return 'not-published'
  const address = siteAddress(site.origin, path)
  return address === null ? 'no-address' : { address }
}

/**
 * The item's links sorted for the link check (#1976): `web`, the addresses elsewhere; and
 * `addresses`, its links to the site itself as full addresses on its public origin, which the
 * publish check asks as it asks any web address and the live check judges as the site's own
 * (#1977): each address written in full on the site's own host (`isOnSite`), each path on the site,
 * and the path of each document of the site it links to, read now. A link to a document that is not
 * published, or that names none, and any path or document while the site's own address can't be
 * read, keep the item a draft, each reason once.
 */
export async function siteLinksOf(
  stores: Pick<PublisherStores, 'site'>,
  links: Pick<ItemLinks, 'web' | 'sitePaths' | 'internal'>,
): Promise<{ web: string[]; addresses: string[]; holds: string[] }> {
  const { site } = stores
  const holds = new Set<string>()
  const paths = [...links.sitePaths]
  for (const { collection, id } of links.internal) {
    const path =
      collection === null || id === null ? null : await site.publishedPath(collection, id)
    if (path === null) holds.add(PUBLISHER_HOLD.notOnSite)
    else paths.push(path)
  }
  const onSite = links.web.filter((address) => isOnSite(site.origin, address))
  const addresses: string[] = [...onSite]
  for (const path of new Set(paths)) {
    const address = siteAddress(site.origin, path)
    if (address === null) holds.add(PUBLISHER_HOLD.siteAddress)
    else addresses.push(address)
  }
  const web = links.web.filter((address) => !onSite.includes(address))
  return { web, addresses: [...new Set(addresses)], holds: [...holds] }
}
