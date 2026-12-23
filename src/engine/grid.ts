import type { Problem } from './types'

export const EPS = 1e-6

const DX = [0, 1, 0, -1, 1, 1, -1, -1]
const DY = [-1, 0, 1, 0, -1, 1, 1, -1]

export function passable(p: Problem, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < p.w && y < p.h && p.cost[y * p.w + x] !== Infinity
}

export interface Neighbours {
  cells: Int32Array
  /** 1 for straight moves, √2 for diagonal ones. */
  dist: Float64Array
  count: number
}

export function neighbourBuffer(): Neighbours {
  return { cells: new Int32Array(8), dist: new Float64Array(8), count: 0 }
}

/** Diagonal moves are only allowed when they don't clip the corner of a ridge. */
export function neighbours(p: Problem, cell: number, out: Neighbours): Neighbours {
  const x = cell % p.w
  const y = (cell - x) / p.w
  out.count = 0
  for (let d = 0; d < (p.diagonal ? 8 : 4); d++) {
    const nx = x + DX[d]
    const ny = y + DY[d]
    if (!passable(p, nx, ny)) continue
    if (d >= 4 && !(passable(p, nx, y) && passable(p, x, ny))) continue
    out.cells[out.count] = ny * p.w + nx
    out.dist[out.count++] = d >= 4 ? Math.SQRT2 : 1
  }
  return out
}

/** Never overestimates, because the cheapest ground costs 1. */
export function heuristic(p: Problem, a: number, b: number): number {
  const dx = Math.abs((a % p.w) - (b % p.w))
  const dy = Math.abs(Math.floor(a / p.w) - Math.floor(b / p.w))
  return p.diagonal ? Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy) : dx + dy
}

export function euclidean(p: Problem, a: number, b: number): number {
  return Math.hypot((a % p.w) - (b % p.w), Math.floor(a / p.w) - Math.floor(b / p.w))
}

/** Whether a straight line between two cell centres stays clear of ridges and their corners. */
export function lineOfSight(p: Problem, a: number, b: number): boolean {
  let x = a % p.w
  let y = Math.floor(a / p.w)
  const bx = b % p.w
  const by = Math.floor(b / p.w)
  const dx = Math.abs(bx - x)
  const dy = Math.abs(by - y)
  const sx = Math.sign(bx - x)
  const sy = Math.sign(by - y)
  let error = dx - dy
  while (x !== bx || y !== by) {
    if (error > 0) {
      x += sx
      error -= 2 * dy
    } else if (error < 0) {
      y += sy
      error += 2 * dx
    } else {
      // The line passes exactly through a corner.
      if (!passable(p, x + sx, y) || !passable(p, x, y + sy)) return false
      x += sx
      y += sy
      error += 2 * dx - 2 * dy
    }
    if (!passable(p, x, y)) return false
  }
  return true
}

export function tracePath(parent: Int32Array, end: number): number[] {
  const path = [end]
  while (parent[path[path.length - 1]] >= 0) path.push(parent[path[path.length - 1]])
  return path.reverse()
}

/** Total cost of a route. Any-angle routes run over equal-cost ground, so they cost their length. */
export function pathCost(p: Problem, path: number[], anyAngle = false): number {
  let total = 0
  for (let i = 1; i < path.length; i++) {
    const length = euclidean(p, path[i - 1], path[i])
    total += anyAngle ? length : length * p.cost[path[i]]
  }
  return total
}
