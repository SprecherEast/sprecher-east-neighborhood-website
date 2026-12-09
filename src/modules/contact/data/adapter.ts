import 'server-only'

import type { FormBlock } from '@/payload-types'

import type { ContactAdapter } from '../domain/ports'
import { toContactFormBlock } from './formBlock'

/*
 * The Payload adapter, as the composition root binds it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file `server.ts` may import, exporting one value of the port's `ContactAdapter`
 * type and nothing else.
 */
export const contactAdapter: ContactAdapter<FormBlock> = {
  toFormBlock: toContactFormBlock,
}
