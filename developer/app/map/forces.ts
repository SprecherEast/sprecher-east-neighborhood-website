import { AlphaClock, specForce } from './specForce'
import type { Layout } from './spec'
import type { ViewLink } from './view'

/** The part of a react-force-graph instance (2D or 3D) the forces are set on. */
export type ForceHost = {
  /** Reads a force by name, or sets it when `force` is given (null removes it) */
  d3Force(name: string, force?: unknown): unknown
}

type LinkForce = {
  strength(fn: (link: ViewLink) => number): LinkForce
  links(): ViewLink[]
}

/**
 * Sets the layout's forces: the agreed spec's one tick (`specForce`) in place of the graph library's own. The
 * library keeps its line force only to hold the lines (it pulls with no strength), and applies the move; its
 * charge, centring and collision are removed. `clock` is the layout's alpha (`AlphaClock`); `random` is the dice
 * for parts on one spot (`specForce`).
 */
export function configureForces(
  host: ForceHost,
  layout: Layout = 'organic',
  clock = new AlphaClock(),
  random?: () => number,
) {
  const link = host.d3Force('link') as LinkForce | undefined
  link?.strength(() => 0)
  for (const name of ['charge', 'center', 'collide', 'cluster', 'orbit', 'x', 'y', 'z'])
    host.d3Force(name, null)
  host.d3Force(
    'spec',
    specForce(layout, () => link?.links() ?? [], clock, random),
  )
  return clock
}
