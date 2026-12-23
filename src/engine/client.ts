import type { MapData } from '../core/map'
import type { AlgorithmId } from './registry'
import type { Options, RunResult } from './run'
import type { SolveRequest, SolveResponse } from './worker'

type Callback = (results: RunResult[]) => void

/** Runs searches off the main thread. While one is running, only the latest request waits. */
export class Solver {
  private worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  private nextId = 0
  private running: { id: number; done: Callback } | null = null
  private waiting: { request: SolveRequest; done: Callback } | null = null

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
      if (finished?.id === data.id && !superseded) finished.done(data.results)
    }
  }

  solve(map: MapData, algorithms: AlgorithmId[], options: Options, done: Callback) {
    const request = { id: ++this.nextId, map, algorithms, options }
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

  private send(request: SolveRequest, done: Callback) {
    this.running = { id: request.id, done }
    this.worker.postMessage(request)
  }
}
