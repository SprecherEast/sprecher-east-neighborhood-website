/**
 * Every control 44 px tall (or square) wherever the pointer is a finger (`pointer: coarse`), whatever the width,
 * so a tablet gets the phone's targets; a mouse keeps the compact ones. The `lg:` copy outweighs the kit's own
 * compact size from that width on.
 */
export const COARSE_TARGET = 'pointer-coarse:min-h-11 lg:pointer-coarse:min-h-11'
export const COARSE_ICON = 'pointer-coarse:size-11 lg:pointer-coarse:size-11'

/** A pressable chip: at least 24 px tall (WCAG 2.2 target size) with a mouse, 44 px with a finger. */
export const CHIP_TARGET = `min-h-6 ${COARSE_TARGET}`

/** The small uppercase heading of a group in the panels, 10.5 px with 1 px of letter spacing. */
export const HEADING = 'text-[10.5px] font-semibold tracking-[1px]'
