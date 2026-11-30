/** Things a keyboard user presses Enter or Space on, or moves with the arrow keys: they answer those keys themselves. */
const CONTROLS =
  'button, a[href], summary, select, [role="button"], [role="tab"], [role="switch"], [role="radio"], [role="option"], [role="menuitem"], [role="checkbox"], [role="separator"], [role="slider"], [role="listbox"], [role="tablist"], [role="radiogroup"]'

/** Whether `target` is a control that must keep Enter, Space and the arrow keys for itself. */
export function controlOwnsKey(target: EventTarget | null, key: string): boolean {
  if (!(target instanceof Element)) return false
  if (!['Enter', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) return false
  return target.closest(CONTROLS) !== null
}
