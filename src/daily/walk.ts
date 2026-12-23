import { TERRAIN, WALL, type MapData } from '../core/map'

/**
 * Extends a hand-drawn route towards a cell, one orthogonal step at a time.
 * Coming back over the route rubs it out, and it stops at ridges and at the goal.
 */
export function walk(map: MapData, route: number[], target: number): number[] {
  const back = route.indexOf(target)
  if (back >= 0) return back === route.length - 1 ? route : route.slice(0, back + 1)
  const next = [...route]
  for (let steps = map.w + map.h; steps > 0; steps--) {
    const at = next[next.length - 1]
    if (at === target || at === map.goal) break
    const dx = (target % map.w) - (at % map.w)
    const dy = Math.floor(target / map.w) - Math.floor(at / map.w)
    const across = dx ? at + Math.sign(dx) : -1
    const down = dy ? at + Math.sign(dy) * map.w : -1
    const choices = Math.abs(dx) >= Math.abs(dy) ? [across, down] : [down, across]
    const step = choices.find((c) => c >= 0 && map.terrain[c] !== WALL)
    if (step === undefined) break
    const seen = next.indexOf(step)
    if (seen >= 0) next.length = seen + 1
    else next.push(step)
  }
  return next.length === route.length && next.every((c, i) => c === route[i]) ? route : next
}

export const routeCost = (map: MapData, route: number[]) =>
  route.slice(1).reduce((sum, cell) => sum + TERRAIN[map.terrain[cell]].cost, 0)
