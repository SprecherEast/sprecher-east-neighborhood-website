import type { ViewNode } from './view'

type Moving = ViewNode & { vx?: number; vy?: number }

/** The height of an area's name, and the room beside it, in graph units, at the zoom the overview is read at. */
export const NAME_ROOM = 64
/** The length one letter of an area's name takes, in graph units. */
export const NAME_LETTER = 17

/**
 * The force that gives each area's name its lane in the organic layout. An area's name runs outward along its spoke
 * from the root, so two areas whose spokes run close side by side, with the one's name reaching past the other's
 * node, would draw over each other. Where that happens the two are pushed apart across the spoke, until their names
 * run in lanes of their own. Names of areas in a domain still closed (a count, no names) take no lane.
 */
const PASSES = 3

export function nameRoom(strength = 0.5) {
  let areas: Moving[] = []
  const force = () => {
    for (let pass = 0; pass < PASSES; pass++)
      for (let i = 0; i < areas.length; i++)
        for (let j = i + 1; j < areas.length; j++) {
          const [a, b] = [areas[i], areas[j]]
          const [ax, ay, bx, by] = [a.x ?? 0, a.y ?? 0, b.x ?? 0, b.y ?? 0]
          // the spoke between the two: the root's direction through their middle
          const t = Math.atan2(ay + by, ax + bx)
          const [u, v] = [
            { x: Math.cos(t), y: Math.sin(t) },
            { x: -Math.sin(t), y: Math.cos(t) },
          ]
          const along = (bx - ax) * u.x + (by - ay) * u.y
          const across = (bx - ax) * v.x + (by - ay) * v.y
          // the inner one's name reaches outward over the other's node
          const reach = (along >= 0 ? a : b).label.length * NAME_LETTER
          if (Math.abs(along) > reach + a.radius + b.radius) continue
          const gap = NAME_ROOM - Math.abs(across)
          if (gap <= 0) continue
          const side = across === 0 ? (i % 2 ? 1 : -1) : Math.sign(across)
          const push = gap * strength * 0.5
          // moved at once, not by velocity: the pull to the bias point would otherwise leave the gap half closed
          a.x = ax - v.x * push * side
          a.y = ay - v.y * push * side
          b.x = bx + v.x * push * side
          b.y = by + v.y * push * side
        }
  }
  force.initialize = (all: Moving[]) => {
    areas = all.filter((n) => n.level === 'cluster')
  }
  return force
}
