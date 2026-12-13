/*
 * Who is asking (decision 0026 §3.2, #1857): the signed-in account a request acts as, in the
 * core's words. A use case takes a `Viewer` (or `null` for nobody) as an argument and asks `may`
 * what the viewer may do; the app shell builds it from the session. Pure.
 */
import { roleMay, type Permission } from './permissions'
import type { ItemId } from './itemId'
import type { Role } from './roles'

/** The signed-in account that is asking. Nobody signed in is `null`. */
export type Viewer = { id: ItemId; role: Role }

/** Whether the viewer may do a thing. Nobody may do nothing. */
export const may = (viewer: Viewer | null, permission: Permission): boolean =>
  roleMay(viewer?.role, permission)
