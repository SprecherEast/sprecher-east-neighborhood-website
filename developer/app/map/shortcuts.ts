/** The keyboard shortcuts, in one list: the handler reads it and the help overlay shows it, so they cannot disagree. */
export type Shortcut = { keys: string; does: string }

export const SHORTCUTS: readonly Shortcut[] = [
  { keys: '/', does: 'Find a part (jumps to the search box)' },
  { keys: 'F', does: 'Fit view: everything drawn, in the window' },
  { keys: 'E', does: 'Expand all: every domain with its areas' },
  { keys: 'C', does: 'Collapse: back to the domains' },
  { keys: 'L', does: 'Switch the layout between organic and mind map' },
  { keys: 'D', does: 'Switch between the flat (2D) and the depth (3D) view' },
  { keys: 'T', does: 'Trace a path: from the selected part to the next one you pick' },
  { keys: 'U', does: 'Unpin every part you moved' },
  { keys: 'H', does: 'Hide or show the controls' },
  { keys: 'Z', does: 'Full screen' },
  { keys: '+  and  −', does: 'Zoom in and out' },
  { keys: 'Arrow keys', does: 'Pan the view' },
  { keys: 'Enter', does: 'In the search box, go to the first result' },
  { keys: 'Escape', does: 'Clear the selection, the path or the search' },
  { keys: '?', does: 'This help' },
]

/** What a key press asks for; null when it is not one of the shortcuts. */
export type ShortcutAction =
  | 'search'
  | 'fit'
  | 'expand'
  | 'collapse'
  | 'dimension'
  | 'trace'
  | 'unpin'
  | 'fullscreen'
  | 'layout'
  | 'zoom-in'
  | 'zoom-out'
  | 'escape'
  | 'help'
  | 'panel'

export function actionFor(event: {
  key: string
  shiftKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
}): ShortcutAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null
  const key = event.key
  if (key === '/') return 'search'
  if (key === '?') return 'help'
  if (key === 'Escape') return 'escape'
  if (key === '+' || key === '=') return 'zoom-in'
  if (key === '-' || key === '_') return 'zoom-out'
  const letter = key.length === 1 ? key.toLowerCase() : ''
  const byLetter: Record<string, ShortcutAction> = {
    f: 'fit',
    z: 'fullscreen',
    l: 'layout',
    e: 'expand',
    c: 'collapse',
    d: 'dimension',
    t: 'trace',
    u: 'unpin',
    h: 'panel',
  }
  return byLetter[letter] ?? null
}

/**
 * Whether a key press is a single printable character with no modifier: the shortcuts a reader can turn off (WCAG
 * 2.1.4), since a speech-input user or a stray key may set them off. Escape and the arrows are not.
 */
export function singleCharacter(event: Parameters<typeof actionFor>[0]): boolean {
  return event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey
}
