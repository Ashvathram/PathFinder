import { heuristic, neighbourBuffer, neighbours, tracePath } from '../grid'
import type { SearchFn } from '../types'

export const bfs: SearchFn = (p, rec) => {
  const size = p.w * p.h
  const g = new Float64Array(size)
  const parent = new Int32Array(size).fill(-1)
  const seen = new Uint8Array(size)
  const near = neighbourBuffer()
  const queue = [p.start]
  seen[p.start] = 1
  rec.open(p.start, -1, 0, heuristic(p, p.start, p.goal), 0)
  for (let head = 0; head < queue.length; head++) {
    if (rec.exhausted) return { path: null, truncated: true }
    const cell = queue[head]
    rec.close(cell, cell === p.goal ? 3 : 2)
    if (cell === p.goal) return { path: tracePath(parent, cell) }
    neighbours(p, cell, near)
    for (let i = 0; i < near.count; i++) {
      const next = near.cells[i]
      if (seen[next]) continue
      seen[next] = 1
      parent[next] = cell
      g[next] = g[cell] + near.dist[i] * p.cost[next]
      queue.push(next)
      rec.open(next, cell, g[next], heuristic(p, next, p.goal), 5)
    }
  }
  return { path: null }
}

export const dfs: SearchFn = (p, rec) => {
  const size = p.w * p.h
  const g = new Float64Array(size)
  const parent = new Int32Array(size).fill(-1)
  const closed = new Uint8Array(size)
  const near = neighbourBuffer()
  const stack = [p.start]
  rec.open(p.start, -1, 0, heuristic(p, p.start, p.goal), 0)
  while (stack.length) {
    if (rec.exhausted) return { path: null, truncated: true }
    const cell = stack.pop()!
    if (closed[cell]) continue
    closed[cell] = 1
    rec.close(cell, cell === p.goal ? 3 : 2)
    if (cell === p.goal) return { path: tracePath(parent, cell) }
    neighbours(p, cell, near)
    for (let i = near.count - 1; i >= 0; i--) {
      const next = near.cells[i]
      if (closed[next]) continue
      parent[next] = cell
      g[next] = g[cell] + near.dist[i] * p.cost[next]
      stack.push(next)
      rec.open(next, cell, g[next], heuristic(p, next, p.goal), 5)
    }
  }
  return { path: null }
}

/** Layer by layer like BFS, but only the most promising few cells of each layer survive. */
export const beam: SearchFn = (p, rec) => {
  const size = p.w * p.h
  const g = new Float64Array(size)
  const parent = new Int32Array(size).fill(-1)
  const kept = new Uint8Array(size)
  const near = neighbourBuffer()
  let layer = [p.start]
  kept[p.start] = 1
  rec.open(p.start, -1, 0, heuristic(p, p.start, p.goal), 0)
  while (layer.length) {
    const candidates = new Map<number, { from: number; g: number; f: number }>()
    for (const cell of layer) {
      if (rec.exhausted) return { path: null, truncated: true }
      rec.close(cell, cell === p.goal ? 3 : 2)
      if (cell === p.goal) return { path: tracePath(parent, cell) }
      neighbours(p, cell, near)
      for (let i = 0; i < near.count; i++) {
        const next = near.cells[i]
        if (kept[next]) continue
        const cost = g[cell] + near.dist[i] * p.cost[next]
        const known = candidates.get(next)
        if (known && known.g <= cost) continue
        const h = heuristic(p, next, p.goal)
        candidates.set(next, { from: cell, g: cost, f: cost + h })
        rec.open(next, cell, cost, h, 4)
      }
    }
    const best = [...candidates].sort((a, b) => a[1].f - b[1].f || b[1].g - a[1].g).slice(0, p.beam)
    layer = best.map(([cell, info]) => {
      kept[cell] = 1
      parent[cell] = info.from
      g[cell] = info.g
      return cell
    })
  }
  return { path: null }
}
