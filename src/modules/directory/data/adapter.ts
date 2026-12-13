import 'server-only'

import configPromise from '@payload-config'
import { getPayload } from 'payload'

import type { DirectoryAdapter } from '../domain/ports'
import { payloadDirectoryStore } from './queries'

/*
 * The Payload adapter, as the composition root binds it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file `server.ts` may import, exporting one value of the port's `DirectoryAdapter`
 * type and nothing else (lint and the scan hold it to that).
 */
export const directoryAdapter: DirectoryAdapter = {
  directory: payloadDirectoryStore(() => getPayload({ config: configPromise })),
}
