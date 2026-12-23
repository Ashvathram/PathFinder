import { EPS, heuristic, neighbourBuffer, neighbours, type Neighbours } from '../grid'
import type { SearchFn } from '../types'

interface Frame {
  cell: number
  g: number
  near: Neighbours
  next: number
}

/**
 * Depth-first search under a rising cost limit. It remembers the cheapest cost to each cell within
 * one pass; without that, a grid's many equivalent routes make it take practically forever.
 */
export const idastar: SearchFn = (p, rec) => {
  const best = new Float64Array(p.w * p.h)
  let limit = heuristic(p, p.start, p.goal)

  for (let pass = 0; ; pass++) {
    if (pass > 0) rec.restart(1)
    best.fill(Infinity)
    let nextLimit = Infinity
    const stack: Frame[] = []

    const enter = (cell: number, from: number, g: number) => {
      const h = heuristic(p, cell, p.goal)
      if (g + h > limit + EPS) {
        nextLimit = Math.min(nextLimit, g + h)
        return
      }
      if (g >= best[cell] - EPS) return
      best[cell] = g
      rec.open(cell, from, g, h, 5)
      rec.close(cell, cell === p.goal ? 3 : 2)
      stack.push({ cell, g, near: neighbours(p, cell, neighbourBuffer()), next: 0 })
    }

    enter(p.start, -1, 0)
    while (stack.length) {
      if (rec.exhausted) return { path: null, truncated: true }
      const top = stack[stack.length - 1]
      if (top.cell === p.goal) return { path: stack.map((f) => f.cell) }
      if (top.next === top.near.count) {
        stack.pop()
        continue
      }
      const i = top.next++
      const cell = top.near.cells[i]
      enter(cell, top.cell, top.g + top.near.dist[i] * p.cost[cell])
    }

    if (nextLimit === Infinity) return { path: null }
    limit = nextLimit
  }
}
