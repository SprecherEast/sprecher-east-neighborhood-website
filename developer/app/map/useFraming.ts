import { useMemo, type RefObject } from 'react'

import {
  CONTROLS_REACH,
  CROWDED_WIDTH,
  DETAILS_REACH,
  DOCK_MIN_WIDTH,
  FOLDED_PANEL_HEIGHT,
  OVERVIEW_REACH,
  PANEL_GAP,
  reservedSides,
} from './panelFrame'

type FramingInput = {
  desktop: boolean
  wide: boolean
  leftOpen: boolean
  detailsOpen: boolean
  selected: number
  rootWidth: number
  root: RefObject<HTMLDivElement | null>
}

/** Where the map is framed (the room the panels keep at each edge) and whether, and where, the legend docks. */
export function useFraming({
  desktop,
  wide,
  leftOpen,
  detailsOpen,
  selected,
  rootWidth,
  root,
}: FramingInput) {
  // The panels' default places, so the map is framed in the free space; a panel the reader moves is theirs to place
  // below CROWDED_WIDTH the controls fold to their title bar while the details are open (ControlsPanel)
  const controlsFolded = desktop && detailsOpen && selected >= 0 && rootWidth < CROWDED_WIDTH
  const sides = reservedSides(
    rootWidth,
    desktop && leftOpen && !controlsFolded ? CONTROLS_REACH : 0,
    // the details open unfolded only where it is wide (below that they start as a title bar)
    wide && detailsOpen && selected >= 0 ? DETAILS_REACH : 0,
  )
  // the legend docks along the bottom where it has the room, else it sits in the controls
  const dockLeft = leftOpen && !controlsFolded ? CONTROLS_REACH : PANEL_GAP
  const dockRight = detailsOpen && selected >= 0 ? DETAILS_REACH : OVERVIEW_REACH
  const docked = wide && rootWidth - dockLeft - dockRight >= DOCK_MIN_WIDTH
  const insets = useMemo(
    () => ({
      left: sides.left,
      right: sides.right,
      // on a phone the controls card stays at the top, with the search in it
      top: leftOpen
        ? desktop
          ? controlsFolded
            ? FOLDED_PANEL_HEIGHT
            : 0
          : detailsOpen && selected >= 0
            ? FOLDED_PANEL_HEIGHT
            : 176
        : 0,
      // room for the legend along the bottom of a wide screen, and for the details sheet on a phone
      bottom: wide
        ? 150
        : desktop
          ? 34
          : detailsOpen && selected >= 0
            ? (root.current?.clientHeight ?? 800) * 0.48
            : 56,
    }),
    [desktop, wide, leftOpen, detailsOpen, selected, root, sides.left, sides.right, controlsFolded],
  )

  return { insets, docked, dockLeft, dockRight }
}
