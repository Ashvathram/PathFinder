import type { LoggedRun } from './api'

const KEY = 'pathfinder.runs'
export const KEEP = 50

export function loadRuns(): LoggedRun[] {
  try {
    const runs: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(runs)) return []
    return runs
      .filter((r) => r && ['id', 'title', 'detail', 'code', 'at'].every((k) => typeof r[k] === 'string') && !Number.isNaN(Date.parse(r.at)))
      .slice(0, KEEP)
  } catch {
    return []
  }
}

export function storeRuns(runs: LoggedRun[]) {
  try {
    if (runs.length) localStorage.setItem(KEY, JSON.stringify(runs))
    else localStorage.removeItem(KEY)
  } catch {
    // Full or blocked storage only costs the history.
  }
}

/** Newest first. Repeating the latest run moves nothing and adds nothing. */
export function withRun(runs: LoggedRun[], run: LoggedRun): LoggedRun[] {
  if (runs[0]?.code === run.code && runs[0].title === run.title) return runs
  return [run, ...runs].slice(0, KEEP)
}
