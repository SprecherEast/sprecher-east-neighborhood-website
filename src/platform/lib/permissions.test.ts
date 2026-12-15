import { describe, expect, it } from 'vitest'

import { isStaffRole, PERMISSIONS, roleMay, type Permission } from './permissions'
import { ROLES, type Role } from './roles'
import { may } from './viewer'

/** Every role against every permission: the rules as a table, so a change to one shows here. */
const expected: Record<Permission, Record<Role, boolean>> = {
  administer: { admin: true, editor: false, guest: false, resident: false, agent: false },
  editContent: { admin: true, editor: true, guest: false, resident: false, agent: false },
  suggestContent: { admin: true, editor: true, guest: false, resident: false, agent: true },
}

const roles = Object.values(ROLES)
const permissions = Object.keys(PERMISSIONS) as Permission[]

describe('roleMay', () => {
  it('names exactly the permissions the table covers', () => {
    expect(permissions.sort()).toEqual(Object.keys(expected).sort())
  })

  it.each(permissions.flatMap((p) => roles.map((r) => [p, r] as const)))(
    '%s for %s',
    (permission, role) => {
      expect(roleMay(role, permission)).toBe(expected[permission][role])
    },
  )

  it('is false for no role', () => {
    for (const permission of permissions) {
      expect(roleMay(null, permission)).toBe(false)
      expect(roleMay(undefined, permission)).toBe(false)
    }
  })

  it('is false for a role it does not know', () => {
    for (const permission of permissions) {
      expect(roleMay('superuser' as Role, permission)).toBe(false)
      expect(roleMay('constructor' as Role, permission)).toBe(false)
      expect(roleMay('' as Role, permission)).toBe(false)
    }
  })
})

describe('roleMay with an unknown permission name', () => {
  it('is false, never a throw, for names that are not permissions', () => {
    for (const name of ['nope', 'constructor', 'toString', '__proto__', 'hasOwnProperty', '']) {
      for (const role of roles) expect(roleMay(role, name as Permission)).toBe(false)
    }
  })
})

describe('PERMISSIONS', () => {
  it('cannot change at run time, the table or any list in it', () => {
    expect(Object.isFrozen(PERMISSIONS)).toBe(true)
    for (const list of Object.values(PERMISSIONS)) expect(Object.isFrozen(list)).toBe(true)
  })
})

describe('isStaffRole', () => {
  it('is true for admin and editor only', () => {
    expect(isStaffRole('admin')).toBe(true)
    expect(isStaffRole('editor')).toBe(true)
    for (const role of ['guest', 'resident', 'agent', 'Admin', ' admin', '']) {
      expect(isStaffRole(role)).toBe(false)
    }
  })

  it('is false for anything that is not a role', () => {
    for (const value of [
      undefined,
      null,
      0,
      1,
      true,
      {},
      [],
      ['admin'],
      { toString: () => 'admin' },
    ]) {
      expect(isStaffRole(value)).toBe(false)
    }
  })

  it('answers as roleMay does for editContent on every real role', () => {
    for (const role of roles) expect(isStaffRole(role)).toBe(roleMay(role, 'editContent'))
  })
})

describe('may', () => {
  it('asks the viewer role', () => {
    expect(may({ id: '1', role: ROLES.editor }, 'editContent')).toBe(true)
    expect(may({ id: '1', role: ROLES.editor }, 'administer')).toBe(false)
    expect(may({ id: '2', role: ROLES.agent }, 'suggestContent')).toBe(true)
  })

  it('is false for nobody', () => {
    for (const permission of permissions) expect(may(null, permission)).toBe(false)
  })
})
