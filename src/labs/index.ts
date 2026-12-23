import type { MapData } from '../core/map'
import { toProblem } from '../engine/run'
import type { Problem } from '../engine/types'
import { runCbs } from './cbs'
import { runDstar } from './dstar'
import { runFlow } from './flow'
import { runAnts, runQLearning } from './learning'
import { runRrtPlain, runRrtStar } from './rrt'
import type { Change, LabId, LabOptions, LabResult } from './types'

const RUNNERS: Record<LabId, (map: MapData, p: Problem, options: LabOptions, changes: Change[]) => LabResult> = {
  dstar: runDstar,
  flow: runFlow,
  cbs: runCbs,
  rrt: runRrtPlain,
  rrtstar: runRrtStar,
  qlearning: runQLearning,
  ants: runAnts,
}

export function runLab(id: LabId, map: MapData, options: LabOptions, changes: Change[] = []): LabResult {
  const problem = toProblem(map, { diagonal: options.diagonal, weight: 1, beam: 1, bestOrder: false })
  return RUNNERS[id](map, problem, options, changes)
}
