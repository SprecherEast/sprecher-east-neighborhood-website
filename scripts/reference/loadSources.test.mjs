import { describe, expect, it } from 'vitest'

import { loadSources } from './loadSources.mjs'

/** Importers that record the order they are called in and what step was announced before each. */
function recorder() {
  const log = []
  const importers = {
    importConfig: async () => (log.push('config'), { name: 'config' }),
    importAgents: async () => (log.push('agents'), { mcpOptions: { name: 'mcp' } }),
    step: (name) => log.push(`step: ${name}`),
  }
  return { log, importers }
}

describe('loadSources', () => {
  it('loads the whole Payload config before the agent tools module (see the note in the module)', async () => {
    const { log, importers } = recorder()

    await loadSources(importers)

    expect(log.filter((entry) => !entry.startsWith('step'))).toEqual(['config', 'agents'])
  })

  it('returns the config and the MCP plugin options', async () => {
    const { importers } = recorder()

    expect(await loadSources(importers)).toEqual({
      config: { name: 'config' },
      mcpOptions: { name: 'mcp' },
    })
  })

  it('announces each load before it starts, so a hang names the module that never finished', async () => {
    const { log, importers } = recorder()

    await loadSources(importers)

    expect(log).toEqual([
      'step: loading the Payload config',
      'config',
      'step: loading the AI agent tools module',
      'agents',
    ])
  })

  it('does not start the second load while the first has not finished', async () => {
    const log = []
    let release
    const gate = new Promise((resolve) => (release = resolve))
    const done = loadSources({
      importConfig: async () => (await gate, log.push('config'), {}),
      importAgents: async () => (log.push('agents'), { mcpOptions: {} }),
      step: () => {},
    })
    await Promise.resolve()
    expect(log).toEqual([])

    release()
    await done

    expect(log).toEqual(['config', 'agents'])
  })
})
