/*
 * The permission rules (decision 0026 §1.8, §3.2, #1857): what each role may do, as our own
 * rules. The Payload adapter kit (`src/platform/payload/roles.ts`) answers through them, so
 * Payload's access checks are a second lock that gives the same answer. Pure.
 */
import { ROLES, type Role } from './roles'

/**
 * The things a role decides, each with the roles that may. A role not listed may not: nothing is
 * allowed by default.
 * - `administer`: delete content, manage accounts and settings, run the seed.
 * - `editContent`: create and change content, read drafts and versions, turn on editor preview,
 *   see the admin link.
 * - `suggestContent`: create content held for review.
 */
export const PERMISSIONS = Object.freeze({
  administer: Object.freeze([ROLES.admin]),
  editContent: Object.freeze([ROLES.admin, ROLES.editor]),
  suggestContent: Object.freeze([ROLES.admin, ROLES.editor, ROLES.agent]),
} as const satisfies Record<string, readonly Role[]>)

export type Permission = keyof typeof PERMISSIONS

/**
 * Whether a role may do a thing. No role, a value that is not a listed role, or a permission that
 * is not listed (only reachable through a cast) may do nothing.
 */
export const roleMay = (role: Role | null | undefined, permission: Permission): boolean =>
  typeof role === 'string' &&
  Object.hasOwn(PERMISSIONS, permission) &&
  (PERMISSIONS[permission] as readonly string[]).includes(role)

/** Whether a value is a staff role (admin or editor). Takes any value, so untyped data can be checked. */
export const isStaffRole = (value: unknown): boolean =>
  typeof value === 'string' && roleMay(value as Role, 'editContent')
