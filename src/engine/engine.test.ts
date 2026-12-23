import { describe, expect, it } from 'vitest'
import { createMap, GRASS, OPEN, SAND, SWAMP, WALL, WATER, type MapData } from '../core/map'
import { createRng, type Rng } from '../core/rng'
import { lineOfSight, neighbourBuffer, neighbours, pathCost } from './grid'
import { costsFrom, orderWaypoints } from './order'
import { ALGORITHMS, getAlgorithm } from './registry'
import { solve, toProblem, type Options } from './run'
import { CountingRecorder, EXPLORED, Playhead } from './trace'

const OPTIONS: Options = { diagonal: false, weight: 2, beam: 8, bestOrder: false }

function randomMap(rng: Rng, weighted: boolean, walls = 0.28): MapData {
  const map = createMap(6 + Math.floor(rng() * 12), 6 + Math.floor(rng() * 12))
  const size = map.w * map.h
  const kinds = weighted ? [OPEN, OPEN, GRASS, SAND, SWAMP, WATER] : [OPEN]
  for (let i = 0; i < size; i++) map.terrain[i] = rng() < walls ? WALL : kinds[Math.floor(rng() * kinds.length)]
  map.start = Math.floor(rng() * size)
  do map.goal = Math.floor(rng() * size)
  while (map.goal === map.start)
  map.terrain[map.start] = OPEN
  map.terrain[map.goal] = OPEN
  return map
}

class ShortBudget extends CountingRecorder {
  override get exhausted() {
    return this.steps >= 20_000
  }
}

const COMPLETE = ALGORITHMS.filter((a) => a.id !== 'beam')

for (const diagonal of [false, true]) {
  for (const weighted of [false, true]) {
    describe(`${weighted ? 'mixed terrain' : 'equal-cost ground'}, ${diagonal ? '8' : '4'} directions`, () => {
      const options = { ...OPTIONS, diagonal }
      for (const algorithm of ALGORITHMS.filter((a) => !weighted || !a.needsUniform)) {
        it(algorithm.name, () => {
          const rng = createRng(42)
          let solved = 0
          for (let round = 0; round < 250; round++) {
            const map = randomMap(rng, weighted)
            const problem = toProblem(map, options)
            const best = costsFrom(problem, map.start)[map.goal]
            const { path, truncated } = algorithm.run(problem, new ShortBudget())
            if (truncated) {
              // IDA* can grow explosively on mixed costs; it must stop, and nothing else may need to.
              expect(algorithm.id).toBe('idastar')
              continue
            }
            if (best === Infinity) {
              expect(path).toBeNull()
              continue
            }
            if (!path) {
              expect(COMPLETE).not.toContain(algorithm)
              continue
            }
            solved++
            expect(path[0]).toBe(map.start)
            expect(path.at(-1)).toBe(map.goal)
            const cost = pathCost(problem, path, algorithm.anyAngle)
            if (algorithm.anyAngle) {
              for (let i = 1; i < path.length; i++) expect(lineOfSight(problem, path[i - 1], path[i])).toBe(true)
              continue
            }
            for (let i = 1; i < path.length; i++) {
              const near = neighbours(problem, path[i - 1], neighbourBuffer())
              expect([...near.cells.slice(0, near.count)]).toContain(path[i])
            }
            const promise = algorithm.guarantee({ uniform: !weighted, diagonal, weight: options.weight })
            expect(cost).toBeGreaterThanOrEqual(best - 1e-4)
            if (promise.best) expect(cost).toBeCloseTo(best, 3)
            if (algorithm.id === 'weighted') expect(cost).toBeLessThanOrEqual(best * options.weight + 1e-4)
          }
          expect(solved).toBeGreaterThan(80)
        })
      }
    })
  }
}

describe('line of sight', () => {
  it('is symmetric and blocked by corners', () => {
    const map = createMap(6, 6)
    map.start = 35
    map.goal = 34
    map.terrain[1] = WALL
    const p = toProblem(map, OPTIONS)
    expect(lineOfSight(p, 0, 7)).toBe(false)
    expect(lineOfSight(p, 7, 0)).toBe(false)
    expect(lineOfSight(p, 6, 13)).toBe(true)
  })
})

describe('waypoint order', () => {
  const total = (p: ReturnType<typeof toProblem>, stops: number[]) =>
    stops.slice(1).reduce((sum, cell, i) => sum + costsFrom(p, stops[i])[cell], 0)
  const permutations = (items: number[]): number[][] =>
    items.length < 2 ? [items] : items.flatMap((x, i) => permutations(items.toSpliced(i, 1)).map((r) => [x, ...r]))

  it('matches brute force', () => {
    const rng = createRng(7)
    for (let round = 0; round < 12; round++) {
      const map = randomMap(rng, true, 0)
      const free = [...map.terrain.keys()].filter((c) => c !== map.start && c !== map.goal)
      const stops = Array.from({ length: 5 }, () => free.splice(Math.floor(rng() * free.length), 1)[0])
      const p = toProblem(map, OPTIONS)
      const { order, exact } = orderWaypoints(p, stops)
      const best = Math.min(...permutations(stops).map((o) => total(p, [map.start, ...o, map.goal])))
      expect(exact).toBe(true)
      expect(total(p, [map.start, ...order, map.goal])).toBeCloseTo(best, 6)
    }
  })

  it('visits everything once when approximating', () => {
    const map = createMap(20, 20)
    const stops = Array.from({ length: 14 }, (_, i) => (i * 29 + 3) % 400)
    const p = toProblem(map, OPTIONS)
    const { order, exact } = orderWaypoints(p, stops)
    expect(exact).toBe(false)
    expect([...order].sort()).toEqual([...stops].sort())
    expect(total(p, [map.start, ...order, map.goal])).toBeLessThanOrEqual(total(p, [map.start, ...stops, map.goal]))
  })
})

describe('solve', () => {
  it('joins the legs of a route through waypoints', () => {
    const map = createMap(20, 12)
    map.waypoints = [25, 210]
    const result = solve(map, 'astar', OPTIONS)
    expect(result.outcome).toBe('found')
    expect(result.path.indexOf(25)).toBeLessThan(result.path.indexOf(210))
    expect(result.cost).toBeCloseTo(result.bestCost, 4)
    expect(result.length).toBe(result.path.length - 1)
  })

  it('tells a blocked map from a missed route', () => {
    const map = createMap(11, 11)
    for (let y = 0; y < 11; y++) map.terrain[y * 11 + 5] = WALL
    expect(solve(map, 'astar', OPTIONS).outcome).toBe('blocked')
  })

  it('refuses mixed terrain for equal-cost algorithms', () => {
    const map = createMap(11, 11)
    map.terrain[0] = WATER
    expect(solve(map, 'jps', OPTIONS).outcome).toBe('unsupported')
  })

  it('gives up instead of hanging', () => {
    const map = createMap(90, 60)
    const rng = createRng(3)
    map.terrain.forEach((_, i) => (map.terrain[i] = [OPEN, GRASS, SAND, WATER][Math.floor(rng() * 4)]))
    expect(solve(map, 'idastar', { ...OPTIONS, diagonal: true }).outcome).toBe('gave-up')
  })
})

describe('playhead', () => {
  it('gives the same state whether it plays forwards or rewinds', () => {
    const map = createMap(16, 10)
    map.waypoints = [20]
    for (const { id } of ALGORITHMS) {
      const { trace, expanded } = solve(map, id, OPTIONS)
      const a = new Playhead(trace, 160)
      const b = new Playhead(trace, 160)
      a.seek(trace.length)
      expect(a.expanded).toBe(expanded)
      a.seek(trace.length / 2)
      b.seek(trace.length / 2)
      expect(a.status).toEqual(b.status)
      expect(a.parent).toEqual(b.parent)
      expect(a.ghost).toEqual(b.ghost)
      expect(a.line).toBe(b.line)
    }
  })

  it('marks the goal explored at the end, and every line exists in the pseudocode', () => {
    const map = createMap(16, 10)
    for (const { id } of ALGORITHMS) {
      const { trace, outcome } = solve(map, id, OPTIONS)
      expect(outcome).toBe('found')
      const head = new Playhead(trace, 160)
      head.seek(trace.length)
      if (id !== 'bidirectional') expect(head.status[map.goal]).toBe(EXPLORED)
      expect(Math.max(...trace.line)).toBeLessThan(getAlgorithm(id).pseudocode.length)
    }
  })
})
