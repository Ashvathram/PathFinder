export interface Problem {
  w: number
  h: number
  /** Cost to enter each cell; Infinity for ridges. */
  cost: Float32Array
  start: number
  goal: number
  diagonal: boolean
  /** Heuristic multiplier for Weighted A*. */
  weight: number
  /** Cells kept per layer in Beam search. */
  beam: number
}

export const EV_OPEN = 0
export const EV_CLOSE = 1
export const EV_SCAN = 2
/** IDA* starts over with a larger limit. */
export const EV_RESTART = 3
/** A new leg begins, towards the next waypoint. */
export const EV_LEG = 4

export interface Recorder {
  /** `side` is 1 for the half of a bidirectional search that starts at the goal. */
  open(cell: number, parent: number, g: number, h: number, line: number, side?: number): void
  close(cell: number, line: number, side?: number): void
  scan(cell: number, line: number): void
  restart(line: number): void
  /** True once the step budget is spent; the algorithm must then stop. */
  readonly exhausted: boolean
}

export interface SearchResult {
  /** Route from start to goal, or null when none was found. */
  path: number[] | null
  truncated?: boolean
}

export type SearchFn = (problem: Problem, rec: Recorder) => SearchResult
