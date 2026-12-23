import type { LabResult } from '../labs/types'
import type { RunResult } from './run'

/** Steps spent drawing the finished route once the search is over. */
export const routeSteps = (result: RunResult) =>
  result.path.length ? Math.max(24, Math.round(result.trace.length * 0.12)) : 0

export const totalSteps = (results: RunResult[], lab: LabResult | null) =>
  lab ? lab.length : Math.max(0, ...results.map((r) => r.trace.length + routeSteps(r)))

/** Longer searches play faster, so every run lasts a few seconds at normal speed. */
export const playSeconds = (total: number, lab: LabResult | null) => lab?.seconds ?? Math.min(9, 2.5 + total / 900)

export const revealAt = (result: RunResult, position: number) => {
  const steps = routeSteps(result)
  return steps ? Math.max(0, Math.min(1, (position - result.trace.length) / steps)) : 0
}
