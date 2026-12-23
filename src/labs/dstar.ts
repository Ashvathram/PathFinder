import { cloneMap, isPin, TERRAIN, WALL, type MapData } from '../core/map'
import { createRng } from '../core/rng'
import { astar } from '../engine/algorithms/bestFirst'
import { heuristic, neighbourBuffer, neighbours } from '../engine/grid'
import { Heap } from '../engine/heap'
import { costsFrom } from '../engine/order'
import { CountingRecorder } from '../engine/trace'
import type { Problem } from '../engine/types'
import { DS_CHANGE, DS_EXPAND, DS_MOVE, DS_ROUTE, type Change, type DstarResult, type LabOptions } from './types'

/** Incremental search from the goal back to a moving traveller (Koenig & Likhachev's D* Lite). */
export class DstarLite {
  readonly g: Float64Array
  private readonly rhs: Float64Array
  private readonly queue = new Heap()
  /** The key each queued cell currently holds; older heap entries are ignored. */
  private readonly key1: Float64Array
  private readonly key2: Float64Array
  private km = 0
  private last: number
  private readonly near = neighbourBuffer()
  private readonly around = neighbourBuffer()
  private readonly p: Problem
  private readonly onExpand: (cell: number) => void

  constructor(p: Problem, onExpand: (cell: number) => void) {
    this.p = p
    this.onExpand = onExpand
    const size = p.w * p.h
    this.g = new Float64Array(size).fill(Infinity)
    this.rhs = new Float64Array(size).fill(Infinity)
    this.key1 = new Float64Array(size).fill(NaN)
    this.key2 = new Float64Array(size).fill(NaN)
    this.last = p.start
    this.rhs[p.goal] = 0
    this.enqueue(p.goal)
  }

  private enqueue(cell: number) {
    const least = Math.min(this.g[cell], this.rhs[cell])
    this.key1[cell] = least + heuristic(this.p, this.p.start, cell) + this.km
    this.key2[cell] = least
    this.queue.push(cell, this.key1[cell], this.key2[cell])
  }

  private update(cell: number) {
    if (cell !== this.p.goal) {
      let best = Infinity
      if (this.p.cost[cell] !== Infinity) {
        const { cells, dist, count } = neighbours(this.p, cell, this.around)
        for (let i = 0; i < count; i++) best = Math.min(best, dist[i] * this.p.cost[cells[i]] + this.g[cells[i]])
      }
      this.rhs[cell] = best
    }
    this.key1[cell] = NaN
    if (this.g[cell] !== this.rhs[cell]) this.enqueue(cell)
  }

  /** Bring everything the traveller depends on up to date. */
  repair() {
    const { g, rhs, queue, p } = this
    for (;;) {
      while (queue.size && (queue.peekKey() !== this.key1[queue.peek()] || queue.peekTie() !== this.key2[queue.peek()])) queue.pop()
      if (!queue.size) return
      const k1 = queue.peekKey()
      const k2 = queue.peekTie()
      if (k1 === Infinity) return
      const least = Math.min(g[p.start], rhs[p.start])
      const target = least + this.km
      if (!(k1 < target || (k1 === target && k2 < least) || rhs[p.start] > g[p.start])) return
      const cell = queue.pop()
      this.key1[cell] = NaN
      const now = Math.min(g[cell], rhs[cell])
      const now1 = now + heuristic(p, p.start, cell) + this.km
      if (k1 < now1 || (k1 === now1 && k2 < now)) {
        this.enqueue(cell)
        continue
      }
      this.onExpand(cell)
      if (g[cell] > rhs[cell]) g[cell] = rhs[cell]
      else {
        g[cell] = Infinity
        this.update(cell)
      }
      const { cells, count } = neighbours(p, cell, this.near)
      for (let i = 0; i < count; i++) this.update(cells[i])
    }
  }

  moveTo(cell: number) {
    this.p.start = cell
  }

  /** Call after costs have changed. Corners matter, so every surrounding cell is rechecked. */
  changed(cells: number[]) {
    const { w, h, start } = this.p
    this.km += heuristic(this.p, this.last, start)
    this.last = start
    for (const cell of cells) {
      const x = cell % w
      const y = Math.floor(cell / w)
      for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) this.update(ny * w + nx)
      }
    }
  }

  /** Follow the cheapest next step from the traveller to the goal. */
  route(): number[] | null {
    const { p, g } = this
    if (this.rhs[p.start] === Infinity) return null
    const path = [p.start]
    while (path[path.length - 1] !== p.goal) {
      if (path.length > g.length) return null
      const { cells, dist, count } = neighbours(p, path[path.length - 1], this.near)
      let best = Infinity
      let next = -1
      for (let i = 0; i < count; i++) {
        const cost = dist[i] * p.cost[cells[i]] + g[cells[i]]
        if (cost < best) {
          best = cost
          next = cells[i]
        }
      }
      if (next < 0) return null
      path.push(next)
    }
    return path
  }
}

/** Ridges dropped across the way ahead, as long as some other way remains. */
function surprise(map: MapData, p: Problem, route: number[], roll: number): number[] {
  const ahead = route[Math.min(route.length - 3, 3 + Math.floor(roll * 3))]
  const before = route[route.indexOf(ahead) - 1]
  const x = ahead % p.w
  const y = Math.floor(ahead / p.w)
  const dx = Math.sign(x - (before % p.w))
  const dy = Math.sign(y - Math.floor(before / p.w))
  const cells = [-1, 0, 1]
    .map((k) => [x - dy * k, y + dx * k])
    .filter(([cx, cy]) => cx >= 0 && cy >= 0 && cx < p.w && cy < p.h)
    .map(([cx, cy]) => cy * p.w + cx)
    .filter((c) => !isPin(map, c) && c !== p.start && p.cost[c] !== Infinity)
  const cost = p.cost.slice()
  for (const cell of cells) cost[cell] = Infinity
  return costsFrom({ ...p, cost }, p.start)[p.goal] < Infinity ? cells : []
}

/**
 * Plays out a whole journey. It is deterministic, so adding a change at the present moment leaves
 * everything before it exactly as it was, and playback can carry on from the same step.
 */
export function runDstar(source: MapData, base: Problem, options: LabOptions, drawn: Change[]): DstarResult {
  const map = cloneMap(source)
  const p: Problem = { ...base, cost: base.cost.slice() }
  const rng = createRng(options.seed)
  const type: number[] = []
  const value: number[] = []
  const add = (t: number, v: number) => {
    type.push(t)
    value.push(v)
  }
  const changes: Change[] = []
  const routes: number[][] = []
  const repairs: DstarResult['repairs'] = []
  const search = new DstarLite(p, (cell) => add(DS_EXPAND, cell))
  let surprises = 0
  let moves = 0
  let outcome: DstarResult['outcome'] = 'found'

  const plan = () => {
    search.repair()
    const route = search.route()
    routes.push(route ?? [])
    add(DS_ROUTE, routes.length - 1)
    return route
  }
  const apply = (change: Change) => {
    changes.push(change)
    add(DS_CHANGE, changes.length - 1)
    change.cells.forEach((cell, i) => {
      map.terrain[cell] = change.terrain[i]
      p.cost[cell] = TERRAIN[change.terrain[i]].cost
    })
    search.changed(change.cells)
    const from = type.length
    const route = plan()
    const fresh = new CountingRecorder()
    astar(p, fresh)
    repairs.push({ repaired: type.length - from - 1, fresh: fresh.expanded })
    return route
  }

  let route = plan()
  for (;;) {
    if (options.surprises && surprises < 4 && moves % 6 === 3 && route && route.length > 7) {
      const cells = surprise(map, p, route, rng())
      if (cells.length) {
        surprises++
        route = apply({ at: moves, cells, terrain: cells.map(() => WALL), surprise: true })
      }
    }
    for (const change of drawn) if (change.at === moves) route = apply(change)
    if (!route) {
      outcome = 'blocked'
      break
    }
    if (p.start === p.goal) break
    search.moveTo(route[1])
    route = route.slice(1)
    moves++
    add(DS_MOVE, p.start)
  }

  return {
    kind: 'dstar',
    length: type.length,
    seconds: Math.min(24, 5 + moves * 0.25),
    outcome,
    type: Uint8Array.from(type),
    value: Int32Array.from(value),
    changes,
    routes,
    repairs,
  }
}

/** What the journey looks like at one step of playback. */
export function dstarAt(result: DstarResult, start: number, position: number) {
  const trail = [start]
  let change = -1
  let route = -1
  /** Cells examined since the last change, and before it. */
  let recent: number[] = []
  let earlier: number[] = []
  const end = Math.min(result.length, Math.floor(position))
  for (let i = 0; i < end; i++) {
    const v = result.value[i]
    switch (result.type[i]) {
      case DS_EXPAND:
        recent.push(v)
        break
      case DS_MOVE:
        trail.push(v)
        break
      case DS_CHANGE:
        change = v
        earlier = earlier.concat(recent)
        recent = []
        break
      case DS_ROUTE:
        route = v
        break
    }
  }
  const planning = end > 0 && result.type[end - 1] === DS_EXPAND
  return { trail, walker: trail[trail.length - 1], moves: trail.length - 1, changes: change + 1, route, recent, earlier, planning }
}

/** The map with every change so far applied. */
export function mapAfter(map: MapData, changes: Change[]): MapData {
  if (!changes.length) return map
  const next = cloneMap(map)
  for (const { cells, terrain } of changes) cells.forEach((cell, i) => (next.terrain[cell] = terrain[i]))
  return next
}
