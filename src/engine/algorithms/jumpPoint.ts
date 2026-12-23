import { Heap } from '../heap'
import { euclidean, heuristic, passable, tracePath } from '../grid'
import type { Problem, Recorder, SearchFn } from '../types'

/** Slides from (x, y) in one direction until something interesting turns up. Returns -1 for nothing. */
function jump(p: Problem, rec: Recorder, x: number, y: number, dx: number, dy: number): number {
  const ok = (cx: number, cy: number) => passable(p, cx, cy)
  while (ok(x, y)) {
    const cell = y * p.w + x
    rec.scan(cell, 5)
    if (cell === p.goal || rec.exhausted) return cell
    if (dx && dy) {
      if (jump(p, rec, x + dx, y, dx, 0) >= 0 || jump(p, rec, x, y + dy, 0, dy) >= 0) return cell
      if (!ok(x + dx, y) || !ok(x, y + dy)) return -1
    } else if (dx) {
      // A ridge just ended beside us, so a turn here may be the only way around it.
      if ((ok(x, y - 1) && !ok(x - dx, y - 1)) || (ok(x, y + 1) && !ok(x - dx, y + 1))) return cell
    } else {
      if ((ok(x - 1, y) && !ok(x - 1, y - dy)) || (ok(x + 1, y) && !ok(x + 1, y - dy))) return cell
      // With no diagonal moves, vertical slides also look sideways at every step.
      if (!p.diagonal && (jump(p, rec, x + 1, y, 1, 0) >= 0 || jump(p, rec, x - 1, y, -1, 0) >= 0)) return cell
    }
    x += dx
    y += dy
  }
  return -1
}

/** Directions worth exploring from a cell, given how it was reached. */
function directions(p: Problem, x: number, y: number, dx: number, dy: number): [number, number][] {
  const straight: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]]
  const ok = (ddx: number, ddy: number) => passable(p, x + ddx, y + ddy)
  const canGo = ([ddx, ddy]: [number, number]) =>
    ok(ddx, ddy) && (!ddx || !ddy || (ok(ddx, 0) && ok(0, ddy)))
  let options: [number, number][]
  if (!dx && !dy) options = p.diagonal ? [...straight, [1, -1], [1, 1], [-1, 1], [-1, -1]] : straight
  else if (dx && dy) options = [[dx, 0], [0, dy], [dx, dy]]
  else if (dx) options = [[dx, 0], [0, 1], [0, -1], ...(p.diagonal ? ([[dx, 1], [dx, -1]] as [number, number][]) : [])]
  else options = [[0, dy], [1, 0], [-1, 0], ...(p.diagonal ? ([[1, dy], [-1, dy]] as [number, number][]) : [])]
  return options.filter(canGo)
}

export const jumpPoint: SearchFn = (p, rec) => {
  const size = p.w * p.h
  const g = new Float64Array(size).fill(Infinity)
  const parent = new Int32Array(size).fill(-1)
  const closed = new Uint8Array(size)
  const frontier = new Heap()
  const h0 = heuristic(p, p.start, p.goal)
  g[p.start] = 0
  frontier.push(p.start, h0, h0)
  rec.open(p.start, -1, 0, h0, 0)

  while (frontier.size) {
    if (rec.exhausted) return { path: null, truncated: true }
    const cell = frontier.pop()
    if (closed[cell]) continue
    closed[cell] = 1
    rec.close(cell, cell === p.goal ? 3 : 2)
    if (cell === p.goal) return { path: fillGaps(p, tracePath(parent, cell)) }
    const x = cell % p.w
    const y = Math.floor(cell / p.w)
    const from = parent[cell]
    const inX = from < 0 ? 0 : Math.sign(x - (from % p.w))
    const inY = from < 0 ? 0 : Math.sign(y - Math.floor(from / p.w))
    for (const [dx, dy] of directions(p, x, y, inX, inY)) {
      const next = jump(p, rec, x + dx, y + dy, dx, dy)
      if (next < 0 || closed[next]) continue
      const cost = g[cell] + euclidean(p, cell, next)
      if (cost >= g[next]) continue
      const h = heuristic(p, next, p.goal)
      g[next] = cost
      parent[next] = cell
      frontier.push(next, cost + h, h)
      rec.open(next, cell, cost, h, 7)
    }
  }
  return { path: null }
}

/** Jump points can be far apart; list every cell in between. */
function fillGaps(p: Problem, corners: number[]): number[] {
  const path = [corners[0]]
  for (const corner of corners.slice(1)) {
    let cell = path[path.length - 1]
    while (cell !== corner) {
      const dx = Math.sign((corner % p.w) - (cell % p.w))
      const dy = Math.sign(Math.floor(corner / p.w) - Math.floor(cell / p.w))
      cell += dy * p.w + dx
      path.push(cell)
    }
  }
  return path
}
