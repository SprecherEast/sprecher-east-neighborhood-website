import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BACKUP_HEALTH_FILE } from './backupHealth'
import { GET } from './route'

const { readFile } = vi.hoisted(() => ({ readFile: vi.fn() }))
vi.mock('fs/promises', () => ({ readFile }))

beforeEach(() => {
  readFile.mockReset()
})

describe('GET /api/status/backup', () => {
  it('answers the summary the server wrote, never kept by a cache', async () => {
    readFile.mockResolvedValue('{"state":"ok","checked":"2026-12-13T18:01:00Z"}\n')
    const response = await GET()
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toContain('no-store')
    expect(await response.json()).toEqual({ state: 'ok', checked: '2026-12-13T18:01:00Z' })
    expect(readFile).toHaveBeenCalledWith(BACKUP_HEALTH_FILE, 'utf8')
  })

  it('answers unknown when the server has written no summary', async () => {
    readFile.mockRejectedValue(Object.assign(new Error('missing'), { code: 'ENOENT' }))
    const response = await GET()
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ state: 'unknown' })
  })
})
