import type { MapData } from '../core/map'
import type { Change, LabId, LabOptions, LabResult } from '../labs/types'
import type { AlgorithmId } from './registry'
import type { Options, RunResult } from './run'
import type { LabRequest, SolveRequest, SolveResponse } from './worker'

type Request = SolveRequest | LabRequest
type Callback = (response: SolveResponse) => void

/** Runs searches off the main thread. While one is running, only the latest request waits. */
export class Solver {
  private worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  private nextId = 0
  private running: { id: number; done: Callback } | null = null
  private waiting: { request: Request; done: Callback } | null = null

  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<SolveResponse>) => {
      const finished = this.running
      this.running = null
      const superseded = this.waiting !== null
      if (this.waiting) {
        const { request, done } = this.waiting
        this.waiting = null
        this.send(request, done)
      }
      if (finished?.id === data.id && !superseded) finished.done(data)
    }
  }

  solve(map: MapData, algorithms: AlgorithmId[], options: Options, done: (results: RunResult[]) => void) {
    this.post({ id: ++this.nextId, map, algorithms, options }, ({ results }) => done(results))
  }

  solveLab(map: MapData, lab: LabId, options: LabOptions, changes: Change[], done: (result: LabResult) => void) {
    this.post({ id: ++this.nextId, map, lab, options, changes }, (response) => done(response.lab!))
  }

  private post(request: Request, done: Callback) {
    if (this.running) this.waiting = { request, done }
    else this.send(request, done)
  }

  /** Drop any result that has not arrived yet. */
  cancel() {
    this.waiting = null
    if (this.running) this.running = { ...this.running, done: () => {} }
  }

  dispose() {
    this.worker.terminate()
  }

  private send(request: Request, done: Callback) {
    this.running = { id: request.id, done }
    this.worker.postMessage(request)
  }
}
