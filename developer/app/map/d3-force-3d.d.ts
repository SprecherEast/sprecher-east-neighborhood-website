/**
 * The few forces the map takes from d3-force-3d (the force engine react-force-graph runs on), which ships no
 * types of its own. Each force is a function of the simulation's heat, set up once with the nodes.
 */
declare module 'd3-force-3d' {
  type Accessor<N, T> = T | ((node: N, i: number, nodes: N[]) => T)

  interface Force<N> {
    (alpha: number): void
    initialize?: (nodes: N[], ...rest: unknown[]) => void
  }

  interface CollideForce<N> extends Force<N> {
    radius(radius: Accessor<N, number>): CollideForce<N>
    strength(strength: number): CollideForce<N>
    iterations(iterations: number): CollideForce<N>
  }

  interface PositionForce<N> extends Force<N> {
    strength(strength: Accessor<N, number>): PositionForce<N>
  }

  export function forceCollide<N>(radius?: Accessor<N, number>): CollideForce<N>
  export function forceX<N>(x?: number): PositionForce<N>
  export function forceY<N>(y?: number): PositionForce<N>
  export function forceZ<N>(z?: number): PositionForce<N>

  interface Simulation<N> {
    force(name: string, force?: unknown): Simulation<N> & unknown
    tick(iterations?: number): Simulation<N>
    stop(): Simulation<N>
    alphaDecay(decay: number): Simulation<N>
    velocityDecay(decay: number): Simulation<N>
  }
  export function forceSimulation<N>(nodes?: N[], dimensions?: number): Simulation<N>
  export function forceManyBody(): unknown
  export function forceCenter(): unknown
  export function forceLink(links?: unknown[]): unknown
  export function forceRadial<N>(
    radius: Accessor<N, number>,
    x?: number,
    y?: number,
  ): PositionForce<N>
}
