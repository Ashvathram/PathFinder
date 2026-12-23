import { isUniform, TERRAIN, type MapData } from '../core/map'
import { euclidean, pathCost } from './grid'
import { costsFrom, orderWaypoints } from './order'
import { getAlgorithm, type AlgorithmId } from './registry'
import { CountingRecorder, TraceRecorder, type Trace } from './trace'
import type { Problem } from './types'

export interface Options {
  diagonal: boolean
  weight: number
  beam: number
  bestOrder: boolean
}

export type Outcome = 'found' | 'blocked' | 'missed' | 'gave-up' | 'unsupported'

export interface RunResult {
  algorithm: AlgorithmId
  outcome: Outcome
  trace: Trace
  /** Cells the route passes through; for any-angle routes, just its corners. */
  path: number[]
  cost: number
  length: number
  /** Lowest possible cost using grid moves, for comparison. */
  bestCost: number
  /** Cells explored, counting repeats. */
  expanded: number
  /** Median search time in milliseconds, without recording or drawing. */
  ms: number
  /** Waypoints in the order they were visited. */
  order: number[]
  exactOrder: boolean
}

export function toProblem(map: MapData, options: Options): Problem {
  return {
    w: map.w,
    h: map.h,
    cost: Float32Array.from(map.terrain, (t) => TERRAIN[t].cost),
    start: map.start,
    goal: map.goal,
    diagonal: options.diagonal,
    weight: options.weight,
    beam: options.beam,
  }
}

export function solve(map: MapData, id: AlgorithmId, options: Options): RunResult {
  const algorithm = getAlgorithm(id)
  const base = toProblem(map, options)
  const recorder = new TraceRecorder()
  const result: RunResult = {
    algorithm: id,
    outcome: 'found',
    trace: recorder.finish(),
    path: [],
    cost: 0,
    length: 0,
    bestCost: 0,
    expanded: 0,
    ms: 0,
    order: [...map.waypoints],
    exactOrder: true,
  }
  if (algorithm.needsUniform && !isUniform(map)) return { ...result, outcome: 'unsupported' }

  if (options.bestOrder) {
    const { order, exact } = orderWaypoints(base, map.waypoints)
    result.order = order
    result.exactOrder = exact
  }

  const stops = [map.start, ...result.order, map.goal]
  const legs = stops.slice(1).map((goal, i): Problem => ({ ...base, start: stops[i], goal }))

  for (const [i, leg] of legs.entries()) {
    if (i > 0) recorder.leg()
    const best = costsFrom(leg, leg.start)[leg.goal]
    const { path, truncated } = algorithm.run(leg, recorder)
    if (!path) {
      result.outcome = truncated ? 'gave-up' : best === Infinity ? 'blocked' : 'missed'
      result.path = []
      result.cost = 0
      result.length = 0
      break
    }
    result.bestCost += best
    result.cost += pathCost(leg, path, algorithm.anyAngle)
    for (let k = 1; k < path.length; k++) result.length += euclidean(leg, path[k - 1], path[k])
    result.path.push(...(i ? path.slice(1) : path))
  }

  result.trace = recorder.finish()
  result.expanded = recorder.expanded
  result.ms = measure(() => legs.forEach((leg) => algorithm.run(leg, new CountingRecorder())))
  return result
}

/** Median of a few runs, within a small time budget so slow searches aren't repeated much. */
function measure(work: () => void): number {
  const times: number[] = []
  const deadline = performance.now() + 40
  do {
    const begin = performance.now()
    work()
    times.push(performance.now() - begin)
  } while (times.length < 9 && performance.now() < deadline)
  return times.sort((a, b) => a - b)[times.length >> 1]
}
