import { findEventAddress } from '@/modules/events/server'
import { findPostAddress } from '@/modules/news/server'
import { createRedirects } from '@/modules/site/server'

/**
 * Follows the redirect editors set for a page's address, or the one a rename left. Site pages
 * follows it, and News and Events each give the address of the posts and events it owns: the app
 * shell joins them here, once, for the three pages that mount it (decision 0008, #1919).
 */
export const PayloadRedirects = createRedirects({ post: findPostAddress, event: findEventAddress })
