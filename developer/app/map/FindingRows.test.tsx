// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { findingLinks, ViolationGroup } from './FindingRows'
import { ToRemoveSection } from './LayerSections'
import { fileLinks } from './links'
import type { MapFinding, MapTarget } from './types'

afterEach(cleanup)

const LIST = 'src/modules/news/application/list.ts'
const READ = 'src/modules/news/data/read.ts'
const GITHUB = 'https://github.com/Owner/repo/blob/main'
const REPLACEMENT = 'A storage port in application/, its Payload adapter in data/'
const repository = { owner: 'Owner', name: 'repo' }

const finding = (over: Partial<MapFinding>): MapFinding => ({
  rule: 'L4',
  mark: 'x',
  file: LIST,
  target: 'payload',
  detail: 'import',
  location: `${LIST} imports payload`,
  quickFix: false,
  group: 'business',
  area: 'news',
  replacement: REPLACEMENT,
  resolvedBy: [],
  ...over,
})

const port: MapTarget = {
  id: 'port:storage:news',
  key: 'storage',
  name: 'News storage port',
  area: 'news',
  group: 'business',
  file: 'src/modules/news/application/ports.ts',
  exists: false,
  replaces: [],
  findings: 1,
  locations: 1,
  rules: { L4: 1 },
}

const href = (name: string) => screen.queryByRole('link', { name })?.getAttribute('href')

function open(findings: MapFinding[], checkout = '/Users/me/repo') {
  render(
    <ul>
      <ViolationGroup
        chip="L4"
        name="Payload in application"
        full="Application code does not import Payload"
        replacement={REPLACEMENT}
        findings={findings}
        links={fileLinks(repository, checkout)}
        portName={(id) => (id === port.id ? port.name : id)}
      />
    </ul>,
  )
  fireEvent.click(screen.getByText('Payload in application'))
}

describe('the findings list', () => {
  it('gives every file its Open in GitHub and Open in VS Code buttons, to the exact file', () => {
    open([finding({}), finding({ file: READ, location: 'b', detail: 'getPayload()' })])
    expect(href(`Open ${LIST} in GitHub`)).toBe(`${GITHUB}/${LIST}`)
    expect(href(`Open ${LIST} in VS Code`)).toBe(`vscode://file/Users/me/repo/${LIST}`)
    expect(href(`Open ${READ} in GitHub`)).toBe(`${GITHUB}/${READ}`)
    expect(href(`Open ${READ} in VS Code`)).toBe(`vscode://file/Users/me/repo/${READ}`)
  })

  it('shows only the GitHub button until the checkout folder is saved', () => {
    open([finding({})], '')
    expect(href(`Open ${LIST} in GitHub`)).toBe(`${GITHUB}/${LIST}`)
    expect(href(`Open ${LIST} in VS Code`)).toBeUndefined()
  })

  it('says what replaces the rule, and names the port that replaces a finding', () => {
    open([
      finding({ resolvedBy: [port.id] }),
      finding({ file: 'src/modules/news/ui/card.tsx', location: 'c' }),
    ])
    expect(screen.getByText(REPLACEMENT)).toBeTruthy()
    expect(screen.getAllByText('Replaced by News storage port')).toHaveLength(1)
  })
})

describe('the To remove section, as the details wire it', () => {
  const graph = { repository, targets: [port] }

  it('takes the replacement from the findings, the port name from the graph', () => {
    render(
      <ToRemoveSection
        findings={[finding({ resolvedBy: [port.id] })]}
        ruleTitles={{ L4: 'Application code does not import Payload' }}
        rulesWithLines={new Set(['L4'])}
        {...findingLinks(graph, '/Users/me/repo')}
      />,
    )
    fireEvent.click(screen.getByText('Application layer: storage port'))
    expect(screen.getByText(REPLACEMENT)).toBeTruthy()
    expect(screen.getByText('Replaced by News storage port')).toBeTruthy()
    expect(href(`Open ${LIST} in VS Code`)).toBe(`vscode://file/Users/me/repo/${LIST}`)
  })

  it('names a port the graph does not list by its id', () => {
    expect(findingLinks(graph, '').portName('port:other')).toBe('port:other')
  })
})
