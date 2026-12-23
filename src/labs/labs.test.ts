import { describe, expect, it } from 'vitest'
import { generate, type GeneratorId } from '../core/generate'
import { createMap, GRASS, OPEN, SAND, TERRAIN, WALL, WATER, type MapData } from '../core/map'
import { createRng, type Rng } from '../core/rng'
import { neighbourBuffer, neighbours, pathCost } from '../engine/grid'
import { costsFrom } from '../engine/order'
import { toProblem } from '../engine/run'
import type { Problem } from '../engine/types'
import { planTeam } from './cbs'
import { DstarLite, dstarAt, mapAfter } from './dstar'
import { runLab } from './index'
import { afterDrawnChange, describe as report, labFacts, momentOf, restingPoint } from './describe'
import { clearSegment } from './rrt'
import {
  DEFAULT_LAB_OPTIONS as DEFAULTS, DS_MOVE,
  type CbsResult, type DstarResult, type FlowResult, type LabId, type LearnResult, type RrtResult,
} from './types'

const problemFor = (map: MapData, diagonal = false) => toProblem(map, { diagonal, weight: 1, beam: 1, bestOrder: false })
const make = (id: GeneratorId, seed: number, w = 25, h = 17) => generate(createMap(w, h), id, seed)
const linked = (p: Problem, a: number, b: number) => {
  const near = neighbours(p, a, neighbourBuffer())
  return [...near.cells.slice(0, near.count)].includes(b)
}
const pick = (rng: Rng, n: number) => Math.floor(rng() * n)

function blockedMap() {
  const map = createMap(15, 11)
  for (let y = 0; y < 11; y++) map.terrain[y * 15 + 7] = WALL
  return map
}

describe('D* Lite', () => {
  for (const diagonal of [false, true]) {
    it(`stays optimal through random changes and moves (${diagonal ? 8 : 4} directions)`, () => {
      const rng = createRng(11)
      for (let round = 0; round < 60; round++) {
        const map = createMap(9 + pick(rng, 6), 9 + pick(rng, 6))
        const kinds = [OPEN, OPEN, OPEN, GRASS, SAND, WATER, WALL, WALL]
        map.terrain.forEach((_, i) => i !== map.start && i !== map.goal && (map.terrain[i] = kinds[pick(rng, 8)]))
        const p = problemFor(map, diagonal)
        const search = new DstarLite(p, () => {})
        search.repair()
        for (let step = 0; step < 25; step++) {
          const best = costsFrom(p, p.start)[p.goal]
          const route = search.route()
          if (best === Infinity) expect(route).toBeNull()
          else expect(pathCost(p, route!)).toBeCloseTo(best, 4)
          if (route && route.length > 2 && rng() < 0.6) search.moveTo(route[1])
          const cells = Array.from({ length: 1 + pick(rng, 4) }, () => pick(rng, map.terrain.length))
            .filter((c) => c !== p.start && c !== p.goal)
          for (const cell of cells) p.cost[cell] = TERRAIN[kinds[pick(rng, 8)]].cost
          search.changed(cells)
          search.repair()
        }
      }
    })
  }

  it('keeps the past unchanged when a ridge is drawn mid-journey', () => {
    let tried = 0
    for (let seed = 0; seed < 15; seed++) {
      const map = make('terrain', seed)
      const options = { ...DEFAULTS, seed }
      const before = runLab('dstar', map, options) as DstarResult
      const at = [...before.type.keys()].filter((i) => before.type[i] === DS_MOVE)[8]
      const now = dstarAt(before, map.start, at + 1)
      const route = before.routes[now.route]
      const cell = route[route.indexOf(now.walker) + 3]
      if (!cell || cell === map.goal || now.trail.includes(cell)) continue
      tried++
      const change = { at: now.moves, cells: [cell], terrain: [WALL] }
      const after = runLab('dstar', map, options, [change]) as DstarResult
      expect(after.type.slice(0, at + 1)).toEqual(before.type.slice(0, at + 1))
      expect(after.value.slice(0, at + 1)).toEqual(before.value.slice(0, at + 1))
      expect(dstarAt(before, map.start, momentOf(before, now.moves)).walker).toBe(now.walker)
      const planned = dstarAt(after, map.start, afterDrawnChange(after))
      expect([planned.walker, planned.planning]).toEqual([now.walker, false])
      expect(mapAfter(map, after.changes).terrain[cell]).toBe(WALL)
      expect(dstarAt(after, map.start, after.length).trail).not.toContain(cell)
    }
    expect(tried).toBeGreaterThan(5)
  })

  it('never blocks the way with its own surprises, and arrives by legal steps', () => {
    for (const id of ['terrain', 'maze', 'caves'] as const) {
      for (let seed = 0; seed < 15; seed++) {
        const map = make(id, seed)
        const result = runLab('dstar', map, { ...DEFAULTS, seed }) as DstarResult
        expect(result.outcome).toBe('found')
        const { trail, walker } = dstarAt(result, map.start, result.length)
        expect(walker).toBe(map.goal)
        for (let i = 1; i < trail.length; i++) expect(linked(problemFor(map), trail[i - 1], trail[i])).toBe(true)
      }
    }
  })
})

describe('flow field', () => {
  it('gets everyone home without sharing a cell', () => {
    for (const id of ['terrain', 'maze', 'scatter'] as const) {
      for (let seed = 0; seed < 8; seed++) {
        const map = make(id, seed)
        const p = problemFor(map)
        const r = runLab('flow', map, { ...DEFAULTS, seed }) as FlowResult
        expect(r.outcome).toBe('found')
        const start = r.positions[0]
        expect(r.field[start]).toBeCloseTo(costsFrom(p, start)[p.goal], 3)
        for (let t = 0; t < r.ticks; t++) {
          const row = [...r.positions.slice(t * r.agents, (t + 1) * r.agents)].filter((c) => c >= 0 && c !== p.goal)
          expect(new Set(row).size).toBe(row.length)
          if (t) {
            for (let a = 0; a < r.agents; a++) {
              const [from, to] = [r.positions[(t - 1) * r.agents + a], r.positions[t * r.agents + a]]
              if (to >= 0 && to !== from) expect(linked(p, from, to)).toBe(true)
            }
          }
        }
        expect(Math.max(...r.positions.slice(-r.agents))).toBe(-1)
      }
    }
  })
})

/** Cheapest joint plan for two travellers, found by searching every pair of positions. */
function bruteForce(p: Problem, [a, b]: { start: number; goal: number }[]): number {
  const size = p.w * p.h
  const near = neighbourBuffer()
  const best = new Map([[a.start * size + b.start, 0]])
  const buckets: number[][] = [[a.start * size + b.start]]
  for (let cost = 0; cost < buckets.length && cost < 80; cost++) {
    for (const state of buckets[cost] ?? []) {
      if (best.get(state) !== cost) continue
      const [x, y] = [Math.floor(state / size), state % size]
      if (x === a.goal && y === b.goal) return cost
      const moves = (cell: number) => [cell, ...neighbours(p, cell, near).cells.slice(0, near.count)]
      const ys = moves(y)
      for (const nx of moves(x)) {
        for (const ny of ys) {
          if (nx === ny || (nx === y && ny === x)) continue
          // Waiting at the goal is only free if you never leave again, so only finished pairs rest.
          const next = nx * size + ny
          const total = cost + (x === a.goal && nx === a.goal ? 0 : 1) + (y === b.goal && ny === b.goal ? 0 : 1)
          if (total < (best.get(next) ?? Infinity)) {
            best.set(next, total)
            ;(buckets[total] ??= []).push(next)
          }
        }
      }
    }
  }
  return Infinity
}

describe('Conflict-Based Search', () => {
  it('never clashes, and matches brute force for pairs', () => {
    const rng = createRng(5)
    let solved = 0
    let detours = 0
    for (let round = 0; round < 150; round++) {
      const map = createMap(6, 5)
      map.terrain.forEach((_, i) => (map.terrain[i] = rng() < 0.4 ? WALL : OPEN))
      const free = [...map.terrain.keys()].filter((c) => map.terrain[c] === OPEN)
      if (free.length < 5) continue
      const take = () => free.splice(pick(rng, free.length), 1)[0]
      const agents = [{ start: take(), goal: take() }, { start: take(), goal: take() }]
      const p = problemFor(map)
      const { solution, examined } = planTeam(p, agents)
      if (!solution) continue
      solved++
      const best = bruteForce(p, agents)
      // Brute force lets a traveller leave its goal without paying for the time spent there, so it is a floor.
      expect(solution.cost).toBeGreaterThanOrEqual(best)
      if (solution.cost > examined[0].cost) detours++
      else expect(solution.cost).toBe(best)
      if (solution.cost > best) expect(solution.paths.some((path, i) => path.slice(0, -1).includes(agents[i].goal))).toBe(true)
    }
    expect(solved).toBeGreaterThan(30)
    expect(detours).toBeGreaterThan(2)
  })

  it('solves generated maps with no two travellers together', () => {
    let found = 0
    for (let seed = 0; seed < 12; seed++) {
      const r = runLab('cbs', make('terrain', seed), { ...DEFAULTS, seed }) as CbsResult
      if (r.outcome !== 'found') continue
      found++
      expect(r.agents.length).toBeGreaterThan(1)
      const { paths } = r.rounds[r.rounds.length - 1]
      for (let t = 0; t <= r.makespan; t++) {
        const at = paths.map((path) => path[Math.min(t, path.length - 1)])
        expect(new Set(at).size).toBe(at.length)
      }
      paths.forEach((path, i) => expect([path[0], path.at(-1)]).toEqual([r.agents[i].start, r.agents[i].goal]))
      expect(r.cost).toBeGreaterThanOrEqual(r.selfish)
    }
    expect(found).toBeGreaterThan(8)
  })
})

describe('RRT and RRT*', () => {
  it('find clear routes, and RRT* only ever improves', () => {
    let plain = 0
    let star = 0
    for (let seed = 0; seed < 10; seed++) {
      const map = make('terrain', seed)
      const p = problemFor(map)
      for (const id of ['rrt', 'rrtstar'] as const) {
        const r = runLab(id, map, { ...DEFAULTS, seed }) as RrtResult
        if (r.outcome !== 'found') continue
        r.best.forEach(({ path, cost }, i) => {
          if (i) expect(cost).toBeLessThan(r.best[i - 1].cost)
          let length = 0
          for (let k = 2; k < path.length; k += 2) {
            expect(clearSegment(p, path[k - 2], path[k - 1], path[k], path[k + 1])).toBe(true)
            length += Math.hypot(path[k] - path[k - 2], path[k + 1] - path[k - 1])
          }
          expect(length).toBeCloseTo(cost, 4)
          expect(cost).toBeGreaterThanOrEqual(r.straight - 1e-3)
        })
        if (id === 'rrt') plain += r.best.at(-1)!.cost / r.straight
        else star += r.best.at(-1)!.cost / r.straight
      }
    }
    expect(star).toBeLessThan(plain)
  })

  it('comes within a few percent of a straight line on open ground', () => {
    const r = runLab('rrtstar', createMap(25, 17), DEFAULTS) as RrtResult
    expect(r.best.at(-1)!.cost / r.straight).toBeLessThan(1.06)
  })
})

describe('learners', () => {
  for (const id of ['qlearning', 'ants'] as const) {
    it(`${id}: gets better with practice and ends on a valid route`, () => {
      let ratio = 0
      const seeds = 8
      for (let seed = 0; seed < seeds; seed++) {
        const map = make('terrain', seed)
        const p = problemFor(map)
        const r = runLab(id, map, { ...DEFAULTS, seed }) as LearnResult
        expect(r.outcome).toBe('found')
        expect(r.path[0]).toBe(map.start)
        expect(r.path.at(-1)).toBe(map.goal)
        for (let i = 1; i < r.path.length; i++) expect(linked(p, r.path[i - 1], r.path[i])).toBe(true)
        expect(r.cost).toBeGreaterThanOrEqual(r.optimal - 1e-3)
        expect(r.costs[r.rounds - 1]).toBeLessThanOrEqual(r.costs[0])
        expect(r.snapshots.length).toBe(Math.ceil(r.rounds / r.snapEvery) * map.terrain.length + (r.rounds % r.snapEvery === 1 || r.snapEvery === 1 ? 0 : map.terrain.length))
        ratio += r.cost / r.optimal / seeds
      }
      console.log(id, 'average cost against the best:', ratio.toFixed(3))
      expect(ratio).toBeLessThan(1.25)
    })
  }
})

describe('every lab', () => {
  const ids: LabId[] = ['dstar', 'flow', 'cbs', 'rrt', 'rrtstar', 'qlearning', 'ants']
  for (const id of ids) {
    it(`${id}: repeats exactly for a seed and copes with a blocked map`, () => {
      const map = make('caves', 3)
      expect(runLab(id, map, DEFAULTS)).toEqual(runLab(id, map, DEFAULTS))
      const result = runLab(id, blockedMap(), DEFAULTS)
      expect(result.length).toBeGreaterThan(0)
      if (id !== 'flow') expect(result.outcome).not.toBe('found')
    })
  }

  it('can be described at every step, open or blocked', () => {
    for (const id of ids) {
      for (const map of [make('terrain', 4), blockedMap()]) {
        const result = runLab(id, map, DEFAULTS)
        for (let i = -1; i <= 201; i++) {
          const at = (result.length * i) / 200
          const { say, stats } = report(id, result, map, at)
          expect(`${say} ${stats.map((s) => `${s.value} ${s.note}`).join(' ')}`).not.toMatch(/NaN|Infinity/)
          labFacts(id, result, map, at, 5)
        }
        expect(restingPoint(result)).toBeLessThanOrEqual(result.length)
      }
    }
  })

  it('finishes quickly on the largest maps', () => {
    const map = make('terrain', 2, 121, 81)
    for (const id of ids) {
      const begin = performance.now()
      const { outcome } = runLab(id, map, DEFAULTS)
      const ms = performance.now() - begin
      console.log(id, outcome, Math.round(ms), 'ms')
      expect(ms).toBeLessThan(8000)
    }
  }, 60000)
})
