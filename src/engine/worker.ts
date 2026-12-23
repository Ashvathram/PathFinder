import type { MapData } from '../core/map'
import type { AlgorithmId } from './registry'
import { solve, type Options, type RunResult } from './run'

export interface SolveRequest {
  id: number
  map: MapData
  algorithms: AlgorithmId[]
  options: Options
}

export interface SolveResponse {
  id: number
  results: RunResult[]
}

const scope = self as unknown as {
  onmessage: (event: MessageEvent<SolveRequest>) => void
  postMessage(message: SolveResponse, transfer: Transferable[]): void
}

scope.onmessage = ({ data }) => {
  const results = data.algorithms.map((algorithm) => solve(data.map, algorithm, data.options))
  const buffers = results.flatMap(({ trace }) =>
    [trace.kind, trace.cell, trace.parent, trace.g, trace.h, trace.line, trace.side].map((a) => a.buffer),
  )
  scope.postMessage({ id: data.id, results }, buffers)
}
