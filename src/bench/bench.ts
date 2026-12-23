import { generate, type GeneratorId } from '../core/generate'
import { createMap } from '../core/map'
import { createRng } from '../core/rng'
import { DEFAULT_OPTIONS } from '../core/storage'
import { pathCost } from '../engine/grid'
import { costsFrom } from '../engine/order'
import { ALGORITHMS, type AlgorithmId } from '../engine/registry'
import { toProblem } from '../engine/run'
import { CountingRecorder } from '../engine/trace'

export type Ground = 'ridges' | 'terrain'

export const MAPS = 100
const SHAPES: Record<Ground, GeneratorId[]> = { ridges: ['caves', 'division', 'scatter', 'maze'], terrain: ['terrain'] }

export interface Score {
  algorithm: AlgorithmId
  /** Null when it found no route. */
  cost: number | null
  explored: number
  ms: number
}

/** Mixed terrain rules out the algorithms that need equal-cost ground. */
export const entrants = (ground: Ground) => ALGORITHMS.filter((a) => ground === 'ridges' || !a.needsUniform)

/** Browsers round their clocks, so quick searches are repeated and averaged. */
function timed(work: () => void, enough: number): number {
  const begin = performance.now()
  let rounds = 0
  let elapsed = 0
  do {
    work()
    rounds++
    elapsed = performance.now() - begin
  } while (elapsed < enough && rounds < 60)
  return elapsed / rounds
}

/** Every algorithm on one map; costs are relative to the cheapest grid route. */
export function benchMap(ground: Ground, seed: number, index: number, enough = 2): Score[] {
  const shapes = SHAPES[ground]
  const mapSeed = Math.floor(createRng(seed + index * 7919)() * 2 ** 32)
  const map = generate(createMap(45, 31), shapes[index % shapes.length], mapSeed)
  const problem = toProblem(map, DEFAULT_OPTIONS)
  const best = costsFrom(problem, problem.start)[problem.goal]
  return entrants(ground).map((algorithm) => {
    const recorder = new CountingRecorder()
    const { path } = algorithm.run(problem, recorder)
    return {
      algorithm: algorithm.id,
      cost: path && pathCost(problem, path, algorithm.anyAngle) / best,
      explored: recorder.expanded,
      ms: timed(() => algorithm.run(problem, new CountingRecorder()), enough),
    }
  })
}

export type Measure = 'explored' | 'cost' | 'ms'

export interface Spread {
  low: number
  middle: number
  high: number
}

export interface Row {
  algorithm: AlgorithmId
  solved: number
  maps: number
  explored: Spread | null
  cost: Spread | null
  ms: Spread | null
}

/** The value below which a given share of the sorted numbers falls, interpolating between neighbours. */
export function quantile(sorted: number[], share: number): number {
  const at = (sorted.length - 1) * share
  const below = Math.floor(at)
  return sorted[below] + (sorted[Math.min(below + 1, sorted.length - 1)] - sorted[below]) * (at - below)
}

/** Medians and the middle 80%, over the maps each algorithm solved. */
export function summarise(scores: Score[]): Row[] {
  return ALGORITHMS.flatMap(({ id }) => {
    const mine = scores.filter((s) => s.algorithm === id)
    if (!mine.length) return []
    const solved = mine.filter((s) => s.cost !== null)
    const spread = (key: Measure): Spread | null => {
      if (!solved.length) return null
      const values = solved.map((s) => s[key]!).sort((a, b) => a - b)
      return { low: quantile(values, 0.1), middle: quantile(values, 0.5), high: quantile(values, 0.9) }
    }
    return [{ algorithm: id, solved: solved.length, maps: mine.length, explored: spread('explored'), cost: spread('cost'), ms: spread('ms') }]
  })
}
