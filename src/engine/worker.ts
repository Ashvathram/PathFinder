import type { MapData } from '../core/map'
import { runLab } from '../labs'
import type { Change, LabId, LabOptions, LabResult } from '../labs/types'
import type { AlgorithmId } from './registry'
import { solve, type Options, type RunResult } from './run'

export interface SolveRequest {
  id: number
  map: MapData
  algorithms: AlgorithmId[]
  options: Options
}

export interface LabRequest {
  id: number
  map: MapData
  lab: LabId
  options: LabOptions
  changes: Change[]
}

export interface SolveResponse {
  id: number
  results: RunResult[]
  lab?: LabResult
}

const scope = self as unknown as {
  onmessage: (event: MessageEvent<SolveRequest | LabRequest>) => void
  postMessage(message: SolveResponse, transfer: Transferable[]): void
}

scope.onmessage = ({ data }) => {
  if ('lab' in data) {
    scope.postMessage({ id: data.id, results: [], lab: runLab(data.lab, data.map, data.options, data.changes) }, [])
    return
  }
  const results = data.algorithms.map((algorithm) => solve(data.map, algorithm, data.options))
  const buffers = results.flatMap(({ trace }) =>
    [trace.kind, trace.cell, trace.parent, trace.g, trace.h, trace.line, trace.side].map((a) => a.buffer),
  )
  scope.postMessage({ id: data.id, results }, buffers)
}
