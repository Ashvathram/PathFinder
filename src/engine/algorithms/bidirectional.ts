import { Heap } from '../heap'
import { EPS, heuristic, neighbourBuffer, neighbours, tracePath } from '../grid'
import type { SearchFn } from '../types'

export const bidirectional: SearchFn = (p, rec) => {
  const size = p.w * p.h
  const near = neighbourBuffer()
  const sides = [
    { from: p.start, to: p.goal },
    { from: p.goal, to: p.start },
  ].map(({ from, to }, id) => {
    const side = {
      id,
      to,
      g: new Float64Array(size).fill(Infinity),
      parent: new Int32Array(size).fill(-1),
      closed: new Uint8Array(size),
      frontier: new Heap(),
    }
    const h = heuristic(p, from, to)
    side.g[from] = 0
    side.frontier.push(from, h, h)
    rec.open(from, -1, 0, h, 0, id)
    return side
  })

  let best = p.start === p.goal ? 0 : Infinity
  let meeting = p.start === p.goal ? p.start : -1

  for (;;) {
    if (rec.exhausted) return { path: null, truncated: true }
    for (const { frontier, closed } of sides) while (frontier.size && closed[frontier.peek()]) frontier.pop()
    const [a, b] = sides
    // Once either side's cheapest estimate reaches the best route, nothing better is left.
    if (Math.max(a.frontier.peekKey(), b.frontier.peekKey()) >= best - EPS) break
    if (!a.frontier.size || !b.frontier.size) break

    const side = a.frontier.size <= b.frontier.size ? a : b
    const other = side === a ? b : a
    const cell = side.frontier.pop()
    side.closed[cell] = 1
    rec.close(cell, 2, side.id)
    neighbours(p, cell, near)
    for (let i = 0; i < near.count; i++) {
      const next = near.cells[i]
      if (side.closed[next]) continue
      // Walking backwards from the goal, the step into `cell` is the one being paid for.
      const cost = side.g[cell] + near.dist[i] * p.cost[side.id === 0 ? next : cell]
      if (cost >= side.g[next]) continue
      const h = heuristic(p, next, side.to)
      side.g[next] = cost
      side.parent[next] = cell
      side.frontier.push(next, cost + h, h)
      const total = cost + other.g[next]
      const met = total < best
      if (met) {
        best = total
        meeting = next
      }
      rec.open(next, cell, cost, h, met ? 5 : 4, side.id)
    }
  }

  if (meeting < 0) return { path: null }
  const front = tracePath(sides[0].parent, meeting)
  const back = tracePath(sides[1].parent, meeting).reverse()
  return { path: [...front, ...back.slice(1)] }
}
