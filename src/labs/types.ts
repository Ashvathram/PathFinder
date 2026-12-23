export type LabId = 'dstar' | 'flow' | 'cbs' | 'rrt' | 'rrtstar' | 'qlearning' | 'ants'

/** An edit made part-way through a D* Lite journey. */
export interface Change {
  /** Moves the traveller had made when it happened. */
  at: number
  cells: number[]
  terrain: number[]
  /** Placed by the app rather than drawn. */
  surprise?: boolean
}

export interface LabOptions {
  diagonal: boolean
  seed: number
  surprises: boolean
  crowd: number
  team: number
  samples: number
  episodes: number
  rate: number
  curiosity: number
  ants: number
  evaporation: number
}

export const DEFAULT_LAB_OPTIONS: LabOptions = {
  diagonal: false,
  seed: 1,
  surprises: true,
  crowd: 60,
  team: 4,
  samples: 1500,
  episodes: 200,
  rate: 0.8,
  curiosity: 0.1,
  ants: 20,
  evaporation: 0.2,
}

interface Base {
  /** Playback length, in steps. */
  length: number
  /** How long playback takes at normal speed. */
  seconds: number
  outcome: 'found' | 'blocked' | 'missed' | 'gave-up'
}

export const DS_EXPAND = 0
export const DS_MOVE = 1
export const DS_CHANGE = 2
export const DS_ROUTE = 3

export interface DstarResult extends Base {
  kind: 'dstar'
  type: Uint8Array
  /** The cell for expansions and moves; an index into changes or routes otherwise. */
  value: Int32Array
  changes: Change[]
  routes: number[][]
  /** For each change: cells the repair examined, and what A* would have needed starting over. */
  repairs: { repaired: number; fresh: number }[]
}

export const FLOW_FIELD_STEPS = 80
export const FLOW_TICK = 4

export interface FlowResult extends Base {
  kind: 'flow'
  /** Cost from each cell to the goal. */
  field: Float32Array
  farthest: number
  /** The best next cell from each cell, or -1. */
  next: Int32Array
  agents: number
  ticks: number
  /** Cell of each traveller at each tick, or -1 once it has arrived. */
  positions: Int32Array
  explored: number
  separate: number
}

export const CBS_ROUND = 12
export const CBS_MOVE = 8

export interface CbsResult extends Base {
  kind: 'cbs'
  agents: { start: number; goal: number }[]
  rounds: { paths: number[][]; clash: { a: number; b: number; cell: number; time: number } | null }[]
  /** How many plans were examined; long searches show only some of them. */
  examined: number
  cost: number
  /** Total moves if everyone ignored everyone else. */
  selfish: number
  makespan: number
}

export interface RrtResult extends Base {
  kind: 'rrt'
  x: Float32Array
  y: Float32Array
  /** Each event attaches a node to a parent; a node appearing again has been re-attached. */
  node: Int32Array
  parent: Int32Array
  best: { at: number; cost: number; path: number[] }[]
  straight: number
}

export const TRAIL_LIMIT = 600

export interface LearnResult extends Base {
  kind: 'learn'
  rounds: number
  walkers: number
  /** Steps of playback per round. */
  pace: number
  /** Cost of each round's best route; Infinity if nobody arrived. */
  costs: Float32Array
  /** What had been learned about each cell, from 0 to 1, or -1 for cells never visited. */
  snapshots: Float32Array
  snapEvery: number
  trails: Int32Array
  /** Where each walker's trail begins; one extra entry marks the end. */
  offsets: Int32Array
  path: number[]
  cost: number
  optimal: number
}

export type LabResult = DstarResult | FlowResult | CbsResult | RrtResult | LearnResult
