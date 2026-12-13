// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ViolationGroup } from './FindingRows'
import { fileLinks } from './links'
import type { MapFinding } from './types'

afterEach(cleanup)

const finding = (over: Partial<MapFinding>): MapFinding => ({
  rule: 'L4',
  mark: 'x',
  file: 'src/modules/news/application/list.ts',
  target: 'payload',
  detail: 'import',
  location: 'src/modules/news/application/list.ts imports payload',
  quickFix: false,
  group: 'business',
  area: 'news',
  replacement: 'A storage port in application/, its Payload adapter in data/',
  resolvedBy: [],
  ...over,
})

const ports = new Map([['port:storage:news', 'News storage port']])

function open(findings: MapFinding[], checkout = '/Users/me/repo') {
  render(
    <ul>
      <ViolationGroup
        chip="L4"
        name="Payload in application"
        full="Application code does not import Payload"
        replacement={findings[0].replacement}
        findings={findings}
        links={fileLinks({ owner: 'Owner', name: 'repo' }, checkout)}
        portName={(id) => ports.get(id) ?? id}
      />
    </ul>,
  )
  fireEvent.click(screen.getByText('Payload in application'))
}

describe('the findings list', () => {
  it('gives every file its Open in GitHub and Open in VS Code buttons, to the exact file', () => {
    open([
      finding({}),
      finding({ file: 'src/modules/news/data/read.ts', location: 'b', detail: 'getPayload()' }),
    ])
    expect(screen.getByRole('link', { name: 'Open list.ts in GitHub' })).toHaveProperty(
      'href',
      'https://github.com/Owner/repo/blob/main/src/modules/news/application/list.ts',
    )
    expect(screen.getByRole('link', { name: 'Open list.ts in VS Code' })).toHaveProperty(
      'href',
      'vscode://file/Users/me/repo/src/modules/news/application/list.ts',
    )
    expect(screen.getByRole('link', { name: 'Open read.ts in GitHub' })).toHaveProperty(
      'href',
      'https://github.com/Owner/repo/blob/main/src/modules/news/data/read.ts',
    )
  })

  it('shows only the GitHub button until the checkout folder is saved', () => {
    open([finding({})], '')
    expect(screen.getByRole('link', { name: 'Open list.ts in GitHub' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Open list.ts in VS Code' })).toBeNull()
  })

  it('says what replaces the rule, and names the port that replaces a finding', () => {
    open([
      finding({ resolvedBy: ['port:storage:news'] }),
      finding({ file: 'src/modules/news/ui/card.tsx', location: 'c', resolvedBy: [] }),
    ])
    expect(screen.getByText(/A storage port in application\//)).toBeTruthy()
    expect(screen.getAllByText('Replaced by News storage port')).toHaveLength(1)
  })
})
