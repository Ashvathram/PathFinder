import type { MapData } from '../core/map'
import { createRng } from '../core/rng'
import { heuristic, neighbourBuffer, neighbours, pathCost } from '../engine/grid'
import { costsFrom } from '../engine/order'
import type { Problem } from '../engine/types'
import { TRAIL_LIMIT, type LabOptions, type LearnResult } from './types'

const MAX_SNAPSHOTS = 100

/** Collects what both learners show: snapshots of what they know, and the trails they walk. */
class Diary {
  readonly costs: number[] = []
  private readonly snapshots: number[][] = []
  private readonly trails: number[][] = []
  readonly snapEvery: number
  private readonly rounds: number
  private readonly walkers: number

  constructor(rounds: number, walkers: number) {
    this.rounds = rounds
    this.walkers = walkers
    this.snapEvery = Math.ceil(rounds / MAX_SNAPSHOTS)
  }

  round(cost: number, trails: number[][], knowledge: () => number[]) {
    if (this.costs.length % this.snapEvery === 0 || this.costs.length === this.rounds - 1) this.snapshots.push(knowledge())
    this.costs.push(cost)
    this.trails.push(...trails.map((trail) => trail.slice(0, TRAIL_LIMIT)))
  }

  finish(p: Problem, path: number[] | null, reachable: number): LearnResult {
    const offsets = [0]
    for (const trail of this.trails) offsets.push(offsets[offsets.length - 1] + trail.length)
    const pace = 10
    return {
      kind: 'learn',
      length: this.rounds * pace,
      seconds: 14,
      outcome: reachable === Infinity ? 'blocked' : path ? 'found' : 'missed',
      rounds: this.rounds,
      walkers: this.walkers,
      pace,
      costs: Float32Array.from(this.costs),
      snapshots: Float32Array.from(this.snapshots.flat()),
      snapEvery: this.snapEvery,
      trails: Int32Array.from(this.trails.flat()),
      offsets: Int32Array.from(offsets),
      path: path ?? [],
      cost: path ? pathCost(p, path) : 0,
      optimal: reachable,
    }
  }
}

const empty = (p: Problem): LearnResult => ({ ...new Diary(0, 0).finish(p, null, Infinity), length: 1 })

/** Every step costs what the ground costs; the only relief is reaching the goal. */
export function runQLearning(_map: MapData, p: Problem, options: LabOptions): LearnResult {
  const size = p.w * p.h
  const reachable = costsFrom(p, p.start)[p.goal]
  if (reachable === Infinity) return empty(p)
  const rng = createRng(options.seed)
  // Untried moves start at 0, which looks better than any real cost, so everything gets tried.
  const q = new Float64Array(size * 8)
  const visited = new Uint8Array(size)
  const near = neighbourBuffer()
  const value = (cell: number) => {
    if (cell === p.goal) return 0
    const { count } = neighbours(p, cell, near)
    let best = -Infinity
    for (let i = 0; i < count; i++) best = Math.max(best, q[cell * 8 + i])
    return best
  }
  const bestMove = (cell: number, count: number) => {
    let best = 0
    let ties = 1
    for (let i = 1; i < count; i++) {
      const gain = q[cell * 8 + i] - q[cell * 8 + best]
      if (gain > 1e-9) {
        best = i
        ties = 1
      } else if (gain > -1e-9 && rng() * ++ties < 1) best = i
    }
    return best
  }
  const diary = new Diary(options.episodes, 1)
  const maxSteps = Math.max(1000, size * 4)

  for (let episode = 0; episode < options.episodes; episode++) {
    // Curiosity fades, so the last rounds show what was learned.
    const curiosity = options.curiosity * Math.max(0, 1 - episode / (options.episodes * 0.8))
    let cell = p.start
    let cost = 0
    const trail = [cell]
    visited[cell] = 1
    for (let step = 0; step < maxSteps && cell !== p.goal; step++) {
      const { cells, dist, count } = neighbours(p, cell, near)
      const move = rng() < curiosity ? Math.floor(rng() * count) : bestMove(cell, count)
      const next = cells[move]
      const paid = dist[move] * p.cost[next]
      const at = cell * 8 + move
      q[at] += options.rate * (-paid + value(next) - q[at])
      cost += paid
      cell = next
      visited[cell] = 1
      trail.push(cell)
    }
    diary.round(cell === p.goal ? cost : Infinity, [trail], () => {
      const values = Array.from({ length: size }, (_, c) => (visited[c] ? value(c) : 1))
      const worst = Math.min(-1e-9, ...values)
      return values.map((v) => (v > 0 ? -1 : 1 - v / worst))
    })
  }

  // The finished policy: always take the move believed to be best.
  const path = [p.start]
  const seen = new Set(path)
  while (path[path.length - 1] !== p.goal) {
    const cell = path[path.length - 1]
    const { cells, count } = neighbours(p, cell, near)
    const next = cells[bestMove(cell, count)]
    if (seen.has(next)) return diary.finish(p, null, reachable)
    seen.add(next)
    path.push(next)
  }
  return diary.finish(p, path, reachable)
}

export const GENERATIONS = 60

/** Ants favour strong scent and progress towards the goal; good routes get the most new scent. */
export function runAnts(_map: MapData, p: Problem, options: LabOptions): LearnResult {
  const size = p.w * p.h
  const reachable = costsFrom(p, p.start)[p.goal]
  if (reachable === Infinity) return empty(p)
  const rng = createRng(options.seed)
  const scent = new Float64Array(size).fill(1)
  const visitedEver = new Uint8Array(size)
  const near = neighbourBuffer()
  const diary = new Diary(GENERATIONS, options.ants)
  let best: number[] | null = null
  let bestCost = Infinity

  for (let round = 0; round < GENERATIONS; round++) {
    const trails: number[][] = []
    const routes: { route: number[]; cost: number }[] = []
    for (let ant = 0; ant < options.ants; ant++) {
      const seen = new Set([p.start])
      const route = [p.start]
      const trail = [p.start]
      while (route.length && route[route.length - 1] !== p.goal) {
        const cell = route[route.length - 1]
        const { cells, dist, count } = neighbours(p, cell, near)
        const here = heuristic(p, cell, p.goal)
        const pull: number[] = []
        let total = 0
        for (let i = 0; i < count; i++) {
          const next = cells[i]
          const detour = dist[i] * p.cost[next] + heuristic(p, next, p.goal) - here
          pull.push(seen.has(next) ? 0 : scent[next] ** 1.5 / (1 + detour) ** 2)
          total += pull[i]
        }
        if (total === 0) {
          // Dead end: walk back the way it came.
          route.pop()
          if (route.length) trail.push(route[route.length - 1])
          continue
        }
        let pick = rng() * total
        let i = 0
        while (i < count - 1 && (pull[i] === 0 || (pick -= pull[i]) > 0)) i++
        while (pull[i] === 0) i--
        const next = cells[i]
        seen.add(next)
        visitedEver[next] = 1
        route.push(next)
        trail.push(next)
      }
      trails.push(trail)
      routes.push({ route, cost: pathCost(p, route) })
    }
    routes.sort((a, b) => a.cost - b.cost)
    if (routes[0].cost < bestCost) {
      bestCost = routes[0].cost
      best = routes[0].route
    }
    for (let c = 0; c < size; c++) scent[c] = Math.max(0.05, scent[c] * (1 - options.evaporation))
    const share = Math.max(1, Math.ceil(options.ants / 4))
    for (const { route, cost } of [...routes.slice(0, share), { route: best!, cost: bestCost }]) {
      for (const cell of route) scent[cell] = Math.min(12, scent[cell] + (4 / share) * (bestCost / cost) ** 2)
    }
    diary.round(routes[0].cost, trails, () => {
      const most = Math.max(...scent)
      return Array.from(scent, (s, c) => (visitedEver[c] || c === p.start ? s / most : -1))
    })
  }
  return diary.finish(p, best, reachable)
}
