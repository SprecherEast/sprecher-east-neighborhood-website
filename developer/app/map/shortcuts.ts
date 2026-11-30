/** The keyboard shortcuts, in one list: the handler reads it and the help overlay shows it, so they cannot disagree. */
export type Shortcut = { keys: string; does: string }

export const SHORTCUTS: readonly Shortcut[] = [
  { keys: '/', does: 'Find a part (jumps to the search box)' },
  { keys: 'F', does: 'Fit the whole map in the window' },
  { keys: 'E', does: 'Expand every folded group' },
  { keys: 'C', does: 'Collapse everything below the first level' },
  { keys: 'M', does: 'Switch between the free layout and the mind map' },
  { keys: 'T', does: 'Trace a path: from the selected part to the next one you pick' },
  { keys: 'U', does: 'Unpin every part you moved' },
  { keys: 'Shift + F', does: 'Full screen' },
  { keys: '+  and  −', does: 'Zoom in and out' },
  {
    keys: 'Arrow keys',
    does: 'With a part selected, move to the connected part in that direction; with none, pan',
  },
  { keys: 'Shift + arrow keys', does: 'Pan the view' },
  { keys: 'Enter', does: 'Fold or unfold the selected part' },
  { keys: 'Escape', does: 'Clear the selection, the path or the search' },
  { keys: '?', does: 'This help' },
]

/** What a key press asks for; null when it is not one of the shortcuts. */
export type ShortcutAction =
  | 'search'
  | 'fit'
  | 'expand'
  | 'collapse'
  | 'layout'
  | 'trace'
  | 'unpin'
  | 'fullscreen'
  | 'zoom-in'
  | 'zoom-out'
  | 'toggle-fold'
  | 'escape'
  | 'help'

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
  if (key === 'Enter') return 'toggle-fold'
  if (key === '+' || key === '=') return 'zoom-in'
  if (key === '-' || key === '_') return 'zoom-out'
  const letter = key.length === 1 ? key.toLowerCase() : ''
  if (letter === 'f') return event.shiftKey ? 'fullscreen' : 'fit'
  const byLetter: Record<string, ShortcutAction> = {
    e: 'expand',
    c: 'collapse',
    m: 'layout',
    t: 'trace',
    u: 'unpin',
  }
  return byLetter[letter] ?? null
}
