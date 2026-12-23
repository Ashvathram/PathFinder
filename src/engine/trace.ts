import { EV_CLOSE, EV_LEG, EV_OPEN, EV_RESTART, EV_SCAN, type Recorder } from './types'

export interface Trace {
  length: number
  kind: Uint8Array
  cell: Int32Array
  parent: Int32Array
  g: Float32Array
  h: Float32Array
  line: Uint8Array
  side: Uint8Array
}

export const STEP_BUDGET = 300_000

/** Counts steps without storing them, so timings don't include the cost of recording. */
export class CountingRecorder implements Recorder {
  steps = 0
  expanded = 0

  get exhausted() {
    return this.steps >= STEP_BUDGET
  }

  open(_cell: number, _parent: number, _g: number, _h: number, _line: number, _side?: number) {
    this.steps++
  }

  close(_cell: number, _line: number, _side?: number) {
    this.steps++
    this.expanded++
  }

  scan(_cell: number, _line: number) {
    this.steps++
  }

  restart(_line: number) {
    this.steps++
  }
}

export class TraceRecorder extends CountingRecorder {
  private kinds: number[] = []
  private cells: number[] = []
  private parents: number[] = []
  private gs: number[] = []
  private hs: number[] = []
  private lines: number[] = []
  private sides: number[] = []

  private add(kind: number, cell: number, parent: number, g: number, h: number, line: number, side: number) {
    this.kinds.push(kind)
    this.cells.push(cell)
    this.parents.push(parent)
    this.gs.push(g)
    this.hs.push(h)
    this.lines.push(line)
    this.sides.push(side)
  }

  override open(cell: number, parent: number, g: number, h: number, line: number, side = 0) {
    super.open(cell, parent, g, h, line, side)
    this.add(EV_OPEN, cell, parent, g, h, line, side)
  }

  override close(cell: number, line: number, side = 0) {
    super.close(cell, line, side)
    this.add(EV_CLOSE, cell, -1, 0, 0, line, side)
  }

  override scan(cell: number, line: number) {
    super.scan(cell, line)
    this.add(EV_SCAN, cell, -1, 0, 0, line, 0)
  }

  override restart(line: number) {
    super.restart(line)
    this.add(EV_RESTART, 0, -1, 0, 0, line, 0)
  }

  leg() {
    this.add(EV_LEG, 0, -1, 0, 0, 0, 0)
  }

  finish(): Trace {
    return {
      length: this.kinds.length,
      kind: Uint8Array.from(this.kinds),
      cell: Int32Array.from(this.cells),
      parent: Int32Array.from(this.parents),
      g: Float32Array.from(this.gs),
      h: Float32Array.from(this.hs),
      line: Uint8Array.from(this.lines),
      side: Uint8Array.from(this.sides),
    }
  }
}

export const UNSEEN = 0
export const SCANNED = 1
export const FRONTIER = 2
export const EXPLORED = 3

/** The state of a search at any step. Moving forwards is incremental; moving back replays. */
export class Playhead {
  readonly trace: Trace
  position = 0
  line = -1
  current = -1
  /** Cells expanded so far, counting repeats. */
  expanded = 0
  passes = 1
  readonly status: Uint8Array
  readonly side: Uint8Array
  /** When each cell was explored, as a count of expansions. */
  readonly order: Int32Array
  readonly parent: Int32Array
  readonly g: Float32Array
  readonly h: Float32Array
  /** Cells explored on earlier legs or passes. */
  readonly ghost: Uint8Array

  constructor(trace: Trace, size: number) {
    this.trace = trace
    this.status = new Uint8Array(size)
    this.side = new Uint8Array(size)
    this.order = new Int32Array(size)
    this.parent = new Int32Array(size).fill(-1)
    this.g = new Float32Array(size)
    this.h = new Float32Array(size)
    this.ghost = new Uint8Array(size)
  }

  seek(target: number) {
    const end = Math.max(0, Math.min(this.trace.length, Math.floor(target)))
    if (end < this.position) this.reset()
    while (this.position < end) this.apply(this.position++)
  }

  private reset() {
    this.position = 0
    this.line = -1
    this.current = -1
    this.expanded = 0
    this.passes = 1
    this.status.fill(UNSEEN)
    this.parent.fill(-1)
    this.ghost.fill(0)
  }

  private apply(i: number) {
    const { kind, cell, parent, g, h, line, side } = this.trace
    const at = cell[i]
    this.line = line[i]
    switch (kind[i]) {
      case EV_OPEN:
        this.status[at] = FRONTIER
        this.side[at] = side[i]
        this.parent[at] = parent[i]
        this.g[at] = g[i]
        this.h[at] = h[i]
        break
      case EV_CLOSE:
        this.status[at] = EXPLORED
        this.side[at] = side[i]
        this.order[at] = ++this.expanded
        this.current = at
        break
      case EV_SCAN:
        if (this.status[at] === UNSEEN) this.status[at] = SCANNED
        break
      case EV_RESTART:
      case EV_LEG:
        if (kind[i] === EV_RESTART) this.passes++
        for (let c = 0; c < this.status.length; c++) if (this.status[c] === EXPLORED) this.ghost[c] = 1
        this.status.fill(UNSEEN)
        this.parent.fill(-1)
        break
    }
  }
}
