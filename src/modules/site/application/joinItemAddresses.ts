import type { ItemAddresses, OtherItemAddresses, PageAddresses } from '../domain/ports'

/**
 * The address of any item a redirect may lead to: Site pages' own pages from `pages`, and a post
 * or an event from the area that owns it, which `others` gives. Each answers as a visitor may see
 * the item, so a draft or a deleted item has no address wherever it lives (#1919).
 */
export function joinItemAddresses(pages: PageAddresses, others: OtherItemAddresses): ItemAddresses {
  return {
    addressOf: ({ type, id }) => (type === 'page' ? pages.addressOf(id) : others[type](id)),
  }
}
