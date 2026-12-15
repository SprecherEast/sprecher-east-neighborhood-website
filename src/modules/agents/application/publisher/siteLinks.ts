import { type ItemLinks, PUBLISHER_HOLD, siteAddress } from '../../domain/autoPublish'
import type { PublisherStores } from './publisherStores'

/**
 * The item's links to the site itself as full addresses on its public origin, for the link check to
 * ask as it asks any web address (#1976): each path on the site, and the path of each document of
 * the site it links to, read now. A link to a document that is not published, or that names none,
 * and any link to the site while its own address can't be read, keep the item a draft, each reason
 * once.
 */
export async function siteLinksOf(
  stores: Pick<PublisherStores, 'site'>,
  links: Pick<ItemLinks, 'sitePaths' | 'internal'>,
): Promise<{ addresses: string[]; holds: string[] }> {
  const { site } = stores
  const holds = new Set<string>()
  const paths = [...links.sitePaths]
  for (const { collection, id } of links.internal) {
    const path =
      collection === null || id === null ? null : await site.publishedPath(collection, id)
    if (path === null) holds.add(PUBLISHER_HOLD.notOnSite)
    else paths.push(path)
  }
  const addresses: string[] = []
  for (const path of new Set(paths)) {
    const address = siteAddress(site.origin, path)
    if (address === null) holds.add(PUBLISHER_HOLD.siteAddress)
    else addresses.push(address)
  }
  return { addresses, holds: [...holds] }
}
