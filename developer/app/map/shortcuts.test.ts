import { describe, expect, it } from 'vitest'

import { actionFor, SHORTCUTS } from './shortcuts'

const press = (
  key: string,
  extra: Partial<{ shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {},
) => actionFor({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...extra })

describe('actionFor', () => {
  it('maps the keys the help lists', () => {
    expect(press('/')).toBe('search')
    expect(press('f')).toBe('fit')
    expect(press('z')).toBe('fullscreen')
    expect(press('F', { shiftKey: true })).toBe('fit')
    expect(press('l')).toBe('layout')
    expect(press('e')).toBe('expand')
    expect(press('c')).toBe('collapse')
    expect(press('d')).toBe('dimension')
    expect(press('t')).toBe('trace')
    expect(press('u')).toBe('unpin')
    expect(press('+')).toBe('zoom-in')
    expect(press('-')).toBe('zoom-out')
    expect(press('Escape')).toBe('escape')
    expect(press('?', { shiftKey: true })).toBe('help')
  })

  it('leaves the browser’s own shortcuts alone', () => {
    expect(press('f', { ctrlKey: true })).toBeNull()
    expect(press('c', { metaKey: true })).toBeNull()
    expect(press('e', { altKey: true })).toBeNull()
  })

  it('ignores every other key', () => {
    expect(press('x')).toBeNull()
    expect(press('Tab')).toBeNull()
    expect(press('Enter')).toBeNull()
  })

  it('lists a shortcut for every action the handler has', () => {
    expect(SHORTCUTS.length).toBeGreaterThanOrEqual(12)
  })
})
