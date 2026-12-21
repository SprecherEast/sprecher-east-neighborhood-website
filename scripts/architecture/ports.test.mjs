import fs from 'node:fs'

import { describe, expect, it } from 'vitest'

import { AREAS, PORTS, RULES, portInstances, selects } from './model.mjs'

const RECORD = new URL(
  '../../docs/architecture/decisions/0026-architecture-model.md',
  import.meta.url,
)

/** The rows of the record's 3.2 table, each as its four cells. */
function recordTable() {
  const text = fs.readFileSync(RECORD, 'utf8')
  const section = text.slice(text.indexOf('#### 3.2'), text.indexOf('**What replaces'))
  return section
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .slice(2)
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim()),
    )
}

const RULE = new Map(RULES.map((r) => [r.id, r]))

describe('the target ports of section 3.2', () => {
  it('has one row per row of the record’s table, in its order, each key once', () => {
    expect(PORTS.map((p) => p.key)).toEqual([
      'storage',
      'contact-storage',
      'plan-source',
      'request-context',
      'background-tasks',
      'request-memo',
      'content-changed',
      'session',
      'authorization-server',
      'email-sender',
      'human-verifier',
      'chart-adapter',
      'categorized',
      'account-reference',
      'data-links',
      'suggestion-intake',
      'image-ref',
      'permissions',
    ])
  })

  it('agrees with the record’s table on every decided column, row by row', () => {
    const replaces = (p) =>
      p.replaces.length > 0
        ? p.replaces.join(', ')
        : p.source
          ? `new, from ${p.source}`
          : 'already right'
    expect(PORTS.map((p) => [p.name, p.usedBy.text, p.implementedBy.text, replaces(p)])).toEqual(
      recordTable(),
    )
  })

  it('gives every storage port its area, as the record lists them', () => {
    expect(PORTS.find((p) => p.key === 'storage').areas).toEqual([
      'events',
      'news',
      'site',
      'directory',
      'accounts',
      'agents',
      'verification',
    ])
  })

  it('names only real business areas', () => {
    const folders = AREAS.map((a) => a.folder)
    for (const p of PORTS) for (const area of p.areas) expect(folders, p.key).toContain(area)
  })

  it('resolves only findings of rules not yet clean, and only of the 3.1 items the row replaces', () => {
    for (const p of PORTS) {
      for (const s of p.resolves) {
        const rule = RULE.get(s.rule)
        expect(rule?.status, `${p.key} ${s.rule}`).not.toBe('enforced')
        expect(
          rule.items.some((item) => p.replaces.includes(item)),
          `${p.key} resolves ${s.rule}, items ${rule.items}, replaces ${p.replaces}`,
        ).toBe(true)
      }
    }
  })

  it('narrows by files that exist, so a moved or deleted file never leaves a selector matching nothing', () => {
    const root = new URL('../../', import.meta.url)
    for (const p of PORTS) {
      for (const file of p.resolves.flatMap((s) => s.files ?? [])) {
        expect(fs.existsSync(new URL(file, root)), `${p.key}: ${file}`).toBe(true)
      }
    }
  })

  it('lists the two ports that already exist with the file they are declared in', () => {
    const existing = PORTS.filter((p) => p.replaces.length === 0 && !p.source)
    expect(existing.map((p) => [p.key, p.file])).toEqual([
      ['human-verifier', 'src/platform/lib/humanCheck.ts'],
      ['chart-adapter', 'src/platform/ui/chart/chartAdapter.ts'],
    ])
  })
})

describe('portInstances', () => {
  const instances = portInstances()

  it('makes one port per area for an area’s port, and one for the others', () => {
    expect(instances.filter((i) => i.key === 'storage').map((i) => i.id)).toEqual(
      ['events', 'news', 'site', 'directory', 'accounts', 'agents', 'verification'].map(
        (a) => `port:storage:${a}`,
      ),
    )
    expect(instances.find((i) => i.key === 'email-sender').id).toBe('port:email-sender')
    expect(new Set(instances.map((i) => i.id)).size).toBe(instances.length)
  })

  it('fills in the area in every path', () => {
    const events = instances.find((i) => i.id === 'port:storage:events')
    expect(events).toMatchObject({
      area: 'events',
      home: 'src/modules/events/domain',
      file: 'src/modules/events/domain/ports.ts',
      usedBy: { paths: ['src/modules/events/application'] },
      implementedBy: { paths: ['src/modules/events/data'] },
      boundIn: ['src/modules/events/server.ts'],
    })
  })

  it('draws the authorization server where it is declared, implemented and bound (#1926)', () => {
    expect(instances.find((i) => i.id === 'port:authorization-server:agents')).toMatchObject({
      file: 'src/modules/agents/domain/ports.ts',
      usedBy: { paths: ['src/modules/agents/application'] },
      implementedBy: { paths: ['src/modules/agents/data/oauth/authorizationServer.ts'] },
      boundIn: ['src/modules/agents/server.ts', 'src/modules/agents/actions.ts'],
    })
  })

  it('draws the account reference where Accounts declares it and the Payload root binds it (#1880)', () => {
    expect(instances.find((i) => i.id === 'port:account-reference:accounts')).toMatchObject({
      file: 'src/modules/accounts/domain/accountReference.ts',
      implementedBy: { paths: ['src/modules/accounts'] },
      boundIn: ['src/payload.config.ts'],
    })
    expect(instances.find((i) => i.id === 'port:data-links:accounts')).toMatchObject({
      file: 'src/modules/accounts/cms/dataLinks.ts',
    })
  })
})

describe('selects', () => {
  const byId = new Map(portInstances().map((i) => [i.id, i]))
  const finding = (extra) => ({ file: 'src/x.ts', target: 'x', area: null, ...extra })

  it('takes an area’s own findings for an area’s port, not another area’s', () => {
    const port = byId.get('port:storage:events')
    expect(selects(port, finding({ rule: 'L4', area: 'events' }))).toBe(true)
    expect(selects(port, finding({ rule: 'L4', area: 'news' }))).toBe(false)
    expect(selects(port, finding({ rule: 'L6', area: 'events' }))).toBe(false)
  })

  it('narrows by target, by the target’s layer, by file and by the copy it is for', () => {
    expect(
      selects(byId.get('port:request-context'), finding({ rule: 'L3', target: 'next/headers' })),
    ).toBe(true)
    expect(
      selects(byId.get('port:request-context'), finding({ rule: 'L3', target: 'react' })),
    ).toBe(false)
    const site = byId.get('port:storage:site')
    const screen = { rule: 'L10', area: 'site', file: 'src/modules/site/ui/Other.tsx' }
    expect(selects(site, finding({ ...screen, target: 'src/modules/site/data/globals.ts' }))).toBe(
      true,
    )
    expect(selects(site, finding({ ...screen, target: '@payloadcms/ui' }))).toBe(false)
    const intake = { rule: 'D3', area: 'agents', target: 'collection:posts' }
    expect(selects(byId.get('port:suggestion-intake:news'), finding(intake))).toBe(true)
    expect(selects(byId.get('port:suggestion-intake:events'), finding(intake))).toBe(false)
  })

  it('takes the generated-type import of the kernel’s content types and the UI kit’s media props as ImageRef’s', () => {
    const imageRef = byId.get('port:image-ref')
    const generated = { rule: 'G9', target: 'src/payload-types.ts' }
    for (const file of ['src/platform/lib/content.ts', 'src/platform/ui/mediaProps.ts'])
      expect(selects(imageRef, finding({ ...generated, file })), file).toBe(true)
    expect(
      selects(imageRef, finding({ ...generated, file: 'src/platform/seo/generateMeta.ts' })),
    ).toBe(false)
  })

  it('leaves out the targets a row excepts', () => {
    const port = {
      area: 'contact',
      resolves: [{ rule: 'L8', exceptTargets: ['payload.sendEmail'] }],
    }
    expect(selects(port, finding({ rule: 'L8', area: 'contact', target: 'payload.find' }))).toBe(
      true,
    )
    expect(
      selects(port, finding({ rule: 'L8', area: 'contact', target: 'payload.sendEmail' })),
    ).toBe(false)
  })

  it('takes a D2 finding on an area’s type, in any area, for that area’s declared data links (#1879)', () => {
    const toPosts = finding({ rule: 'D2', area: 'site', target: 'collection:posts' })
    expect(selects(byId.get('port:data-links:news'), toPosts)).toBe(true)
    expect(selects(byId.get('port:data-links:events'), toPosts)).toBe(false)
    const toEvents = finding({ rule: 'D2', area: 'news', target: 'collection:events' })
    expect(selects(byId.get('port:data-links:events'), toEvents)).toBe(true)
    const toCategories = finding({ rule: 'D2', area: 'news', target: 'collection:categories' })
    expect(selects(byId.get('port:data-links:news'), toCategories)).toBe(false)
  })

  it('gives Contact forms’ own email sends to its storage ports, not the shared email sender (#1882)', () => {
    const send = finding({ rule: 'L8', area: 'contact', target: 'payload.sendEmail' })
    expect(selects(byId.get('port:contact-storage:contact'), send)).toBe(true)
    expect(selects(byId.get('port:email-sender'), send)).toBe(false)
    expect(selects(byId.get('port:email-sender'), { ...send, area: 'verification' })).toBe(true)
  })
})
