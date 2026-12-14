import 'server-only'

import configPromise from '@payload-config'
import { getPayload, type Payload } from 'payload'

/** The Payload the sign-in runs on. */
export const getOAuthPayload = (): Promise<Payload> => getPayload({ config: configPromise })
