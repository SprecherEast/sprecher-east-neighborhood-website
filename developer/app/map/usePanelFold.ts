import { useEffect, useRef, type RefObject } from 'react'

type Fold = {
  /** The panel may fold now (it needs the room: a crowded screen) */
  foldable: boolean
  /** A change folds the panel at once: a pick, Expand all, Collapse */
  foldKey?: string
  /** A change folds the panel once the reader leaves it: a switch turned inside it */
  foldOnLeaveKey?: string
}

/**
 * Folds a panel (`reduce`) when what it needs the room for changes. A pick or Expand all folds it at once, and when
 * the focus was inside it, the focus moves to the panel's expand button (`expand`) so it is never lost. A switch
 * turned inside it folds it only once the reader leaves it, focus moving out or a touch or click outside, so the
 * control in use and the ones next to it stay in reach (WCAG 2.4.3, 3.2.2).
 */
export function usePanelFold(
  panel: RefObject<HTMLElement | null>,
  expand: RefObject<HTMLButtonElement | null>,
  reduce: () => void,
  { foldable, foldKey, foldOnLeaveKey }: Fold,
) {
  const pending = useRef(false)
  const touchedInside = useRef(false)
  const latest = useRef({ reduce, foldable })
  latest.current = { reduce, foldable }

  const inside = (node: EventTarget | null) =>
    node instanceof Node && (panel.current?.contains(node) ?? false)

  // at once: a pick, Expand all or Collapse; the focus, if inside, goes to the expand button
  const firstFold = useRef(true)
  useEffect(() => {
    if (firstFold.current) {
      firstFold.current = false
      return
    }
    if (!latest.current.foldable) return
    const hadFocus = inside(document.activeElement)
    pending.current = false
    latest.current.reduce()
    if (hadFocus) window.setTimeout(() => expand.current?.focus(), 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foldKey])

  // on leaving: a switch turned inside the panel
  const firstLeave = useRef(true)
  useEffect(() => {
    if (firstLeave.current) {
      firstLeave.current = false
      return
    }
    if (!latest.current.foldable) return
    if (inside(document.activeElement) || touchedInside.current) pending.current = true
    else latest.current.reduce()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foldOnLeaveKey])

  useEffect(() => {
    const el = panel.current
    if (!el) return
    const leave = () => {
      if (!pending.current) return
      pending.current = false
      latest.current.reduce()
    }
    const onFocusOut = (e: FocusEvent) => {
      if (!inside(e.relatedTarget)) leave()
    }
    const onPointer = (e: PointerEvent) => {
      touchedInside.current = inside(e.target)
      if (!touchedInside.current) leave()
    }
    el.addEventListener('focusout', onFocusOut)
    document.addEventListener('pointerdown', onPointer, true)
    return () => {
      el.removeEventListener('focusout', onFocusOut)
      document.removeEventListener('pointerdown', onPointer, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel])
}
