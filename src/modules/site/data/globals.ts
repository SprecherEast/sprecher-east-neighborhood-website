import 'server-only'

import configPromise from '@payload-config'
import { getPayload } from 'payload'

import type { FooterContent, HeaderNavLink } from '../domain/nav'
import { toFooterContent, toHeaderNavLinks } from './mappers'

/**
 * A global with its links' pages populated. Not cached here: the composition root (`server.ts`)
 * caches each read until an editor saves the global (#1916).
 */
async function findGlobal<T extends 'header' | 'footer'>(slug: T) {
  const payload = await getPayload({ config: configPromise })

  return payload.findGlobal({
    slug,
    depth: 1,
    // Keeps today's behavior: nav links populate whether or not their page is published
    // yet, since nothing revalidates the header or footer when a page is published (#251)
    overrideAccess: true,
  })
}

/** The header's nav links, resolved. */
export const getHeaderLinks = async (): Promise<HeaderNavLink[]> =>
  toHeaderNavLinks(await findGlobal('header'))

/** The footer's links, resolved, and the forum's address as stored. */
export const getFooterContent = async (): Promise<FooterContent> =>
  toFooterContent(await findGlobal('footer'))
