import type { MapData } from '../core/map'
import { createRng } from '../core/rng'
import type { Problem } from '../engine/types'
import type { LabOptions, RrtResult } from './types'

const STEP = 1.6
/** Room kept between the route and any ridge, in cells. */
const CLEARANCE = 0.18

/** Whether a straight segment stays clear of ridges and the edge of the map. */
export function clearSegment(p: Problem, ax: number, ay: number, bx: number, by: number): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.1))
  for (let i = 0; i <= steps; i++) {
    const x = ax + ((bx - ax) * i) / steps
    const y = ay + ((by - ay) * i) / steps
    for (const [ox, oy] of [[-CLEARANCE, -CLEARANCE], [CLEARANCE, -CLEARANCE], [-CLEARANCE, CLEARANCE], [CLEARANCE, CLEARANCE]]) {
      const cx = Math.floor(x + ox)
      const cy = Math.floor(y + oy)
      if (cx < 0 || cy < 0 || cx >= p.w || cy >= p.h || p.cost[cy * p.w + cx] === Infinity) return false
    }
  }
  return true
}

export function runRrt(p: Problem, options: LabOptions, star: boolean): RrtResult {
  const rng = createRng(options.seed)
  const sx = (p.start % p.w) + 0.5
  const sy = Math.floor(p.start / p.w) + 0.5
  const gx = (p.goal % p.w) + 0.5
  const gy = Math.floor(p.goal / p.w) + 0.5
  const xs = [sx]
  const ys = [sy]
  const parents = [-1]
  const costs = [0]
  const children: number[][] = [[]]
  const node: number[] = [0]
  const parent: number[] = [-1]
  const best: RrtResult['best'] = []
  const nearGoal: number[] = []
  const free = p.cost.reduce((n, c) => n + (c === Infinity ? 0 : 1), 0)

  const gap = (i: number, x: number, y: number) => Math.hypot(xs[i] - x, ys[i] - y)
  const attach = (child: number, to: number) => {
    const old = parents[child]
    if (old >= 0) children[old].splice(children[old].indexOf(child), 1)
    parents[child] = to
    children[to].push(child)
    // A cheaper way in is cheaper for everything beyond it too.
    const stack = [child]
    while (stack.length) {
      const at = stack.pop()!
      costs[at] = costs[parents[at]] + gap(at, xs[parents[at]], ys[parents[at]])
      stack.push(...children[at])
    }
    node.push(child)
    parent.push(to)
  }
  const checkGoal = () => {
    let end = -1
    let least = best.length ? best[best.length - 1].cost - 1e-6 : Infinity
    for (const i of nearGoal) {
      const cost = costs[i] + gap(i, gx, gy)
      if (cost < least) {
        least = cost
        end = i
      }
    }
    if (end < 0) return
    const path = [gx, gy]
    for (let i = end; i >= 0; i = parents[i]) path.unshift(xs[i], ys[i])
    best.push({ at: node.length, cost: least, path })
  }

  if (gap(0, gx, gy) <= STEP && clearSegment(p, sx, sy, gx, gy)) nearGoal.push(0)
  checkGoal()
  for (let round = 0; round < options.samples && (star || !best.length); round++) {
    // Now and then, aim straight for the goal.
    const aim = rng() < 0.05
    const tx = aim ? gx : rng() * p.w
    const ty = aim ? gy : rng() * p.h
    let nearest = 0
    let distance = Infinity
    for (let i = 0; i < xs.length; i++) {
      const d = gap(i, tx, ty)
      if (d < distance) {
        distance = d
        nearest = i
      }
    }
    if (distance < 1e-6) continue
    const reach = Math.min(1, STEP / distance)
    const x = xs[nearest] + (tx - xs[nearest]) * reach
    const y = ys[nearest] + (ty - ys[nearest]) * reach
    if (!clearSegment(p, xs[nearest], ys[nearest], x, y)) continue

    let from = nearest
    let close: number[] = []
    if (star) {
      const n = xs.length + 1
      const radius = Math.min(4, Math.max(STEP * 1.05, 1.5 * Math.sqrt((free * Math.log(n)) / n)))
      close = [...xs.keys()].filter((i) => gap(i, x, y) <= radius && clearSegment(p, xs[i], ys[i], x, y))
      for (const i of close) if (costs[i] + gap(i, x, y) < costs[from] + gap(from, x, y)) from = i
    }
    const added = xs.length
    xs.push(x)
    ys.push(y)
    parents.push(-1)
    costs.push(0)
    children.push([])
    attach(added, from)
    for (const i of close) {
      if (i !== from && costs[added] + gap(added, xs[i], ys[i]) < costs[i] - 1e-9) attach(i, added)
    }
    if (gap(added, gx, gy) <= STEP && clearSegment(p, x, y, gx, gy)) nearGoal.push(added)
    checkGoal()
  }

  return {
    kind: 'rrt',
    length: node.length,
    seconds: star ? 11 : Math.min(9, 3 + node.length / 200),
    outcome: best.length ? 'found' : 'missed',
    x: Float32Array.from(xs),
    y: Float32Array.from(ys),
    node: Int32Array.from(node),
    parent: Int32Array.from(parent),
    best,
    straight: Math.hypot(gx - sx, gy - sy),
  }
}

export const runRrtPlain = (_map: MapData, p: Problem, options: LabOptions) => runRrt(p, options, false)
export const runRrtStar = (_map: MapData, p: Problem, options: LabOptions) => runRrt(p, options, true)
