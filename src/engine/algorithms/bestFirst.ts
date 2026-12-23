import { Heap } from '../heap'
import { heuristic, neighbourBuffer, neighbours, tracePath } from '../grid'
import type { Problem, Recorder, SearchFn, SearchResult } from '../types'

/** Dijkstra, Greedy, A* and Weighted A* differ only in how they rank the frontier. */
function bestFirst(p: Problem, rec: Recorder, gWeight: number, hWeight: number): SearchResult {
  const size = p.w * p.h
  const g = new Float64Array(size).fill(Infinity)
  const parent = new Int32Array(size).fill(-1)
  const closed = new Uint8Array(size)
  const near = neighbourBuffer()
  const frontier = new Heap()

  const add = (cell: number, from: number, cost: number) => {
    const h = heuristic(p, cell, p.goal)
    g[cell] = cost
    parent[cell] = from
    frontier.push(cell, gWeight * cost + hWeight * h, h)
    rec.open(cell, from, cost, h, from < 0 ? 0 : 6)
  }

  add(p.start, -1, 0)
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
      const cost = g[cell] + near.dist[i] * p.cost[next]
      // Greedy ignores cost, so it keeps the first route it finds to a cell.
      if (gWeight === 0 ? g[next] === Infinity : cost < g[next]) add(next, cell, cost)
    }
  }
  return { path: null }
}

export const dijkstra: SearchFn = (p, rec) => bestFirst(p, rec, 1, 0)
export const greedy: SearchFn = (p, rec) => bestFirst(p, rec, 0, 1)
export const astar: SearchFn = (p, rec) => bestFirst(p, rec, 1, 1)
export const weightedAstar: SearchFn = (p, rec) => bestFirst(p, rec, 1, p.weight)
