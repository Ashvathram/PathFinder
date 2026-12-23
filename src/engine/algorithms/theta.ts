import { Heap } from '../heap'
import { euclidean, lineOfSight, neighbourBuffer, neighbours, tracePath } from '../grid'
import type { SearchFn } from '../types'

/** A* that skips straight to a cell's grandparent whenever it can see it. */
export const theta: SearchFn = (p, rec) => {
  const size = p.w * p.h
  const g = new Float64Array(size).fill(Infinity)
  const parent = new Int32Array(size).fill(-1)
  const closed = new Uint8Array(size)
  const near = neighbourBuffer()
  const frontier = new Heap()
  const h0 = euclidean(p, p.start, p.goal)
  g[p.start] = 0
  frontier.push(p.start, h0, h0)
  rec.open(p.start, -1, 0, h0, 0)

  while (frontier.size) {
    if (rec.exhausted) return { path: null, truncated: true }
    const cell = frontier.pop()
    if (closed[cell]) continue
    closed[cell] = 1
    rec.close(cell, cell === p.goal ? 3 : 2)
    if (cell === p.goal) return { path: tracePath(parent, cell) }
    neighbours(p, cell, near)
    for (let i = 0; i < near.count; i++) {
      const next = near.cells[i]
      if (closed[next]) continue
      const shortcut = parent[cell] >= 0 && lineOfSight(p, parent[cell], next)
      const from = shortcut ? parent[cell] : cell
      const cost = g[from] + euclidean(p, from, next)
      if (cost >= g[next]) continue
      const h = euclidean(p, next, p.goal)
      g[next] = cost
      parent[next] = from
      frontier.push(next, cost + h, h)
      rec.open(next, from, cost, h, shortcut ? 5 : 7)
    }
  }
  return { path: null }
}
