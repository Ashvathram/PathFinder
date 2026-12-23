import type { MapData } from '../core/map'
import { createRng } from '../core/rng'
import { astar } from '../engine/algorithms/bestFirst'
import { neighbourBuffer, neighbours } from '../engine/grid'
import { Heap } from '../engine/heap'
import { CountingRecorder } from '../engine/trace'
import type { Problem } from '../engine/types'
import { FLOW_FIELD_STEPS, FLOW_TICK, type FlowResult, type LabOptions } from './types'

const MAX_TICKS = 2000

/** Cost from every cell to the goal, and the neighbour to step to. */
export function flowField(p: Problem): { field: Float64Array; next: Int32Array } {
  const size = p.w * p.h
  const field = new Float64Array(size).fill(Infinity)
  const next = new Int32Array(size).fill(-1)
  const near = neighbourBuffer()
  const frontier = new Heap()
  field[p.goal] = 0
  frontier.push(p.goal, 0)
  while (frontier.size) {
    const key = frontier.peekKey()
    const cell = frontier.pop()
    if (key > field[cell]) continue
    neighbours(p, cell, near)
    for (let i = 0; i < near.count; i++) {
      // Travellers walk towards the goal, so the step into `cell` is the one that costs.
      const cost = key + near.dist[i] * p.cost[cell]
      const from = near.cells[i]
      if (cost < field[from]) {
        field[from] = cost
        next[from] = cell
        frontier.push(from, cost)
      }
    }
  }
  return { field, next }
}

export function runFlow(_map: MapData, p: Problem, options: LabOptions): FlowResult {
  const rng = createRng(options.seed)
  const { field, next } = flowField(p)
  const reachable = [...field.keys()].filter((c) => c !== p.goal && field[c] < Infinity)
  const farthest = reachable.reduce((far, c) => Math.max(far, field[c]), 0)
  // Start in the farther half, so there is a journey to watch.
  const distant = reachable.filter((c) => field[c] > farthest * 0.45)
  const count = Math.min(options.crowd, distant.length)
  const at: number[] = []
  for (let i = 0; i < count; i++) at.push(distant.splice(Math.floor(rng() * distant.length), 1)[0])

  let separate = 0
  for (const start of at) {
    const counter = new CountingRecorder()
    astar({ ...p, start }, counter)
    separate += counter.expanded
  }

  const taken = new Set(at)
  const wait = new Array<number>(count).fill(0)
  const near = neighbourBuffer()
  const frames: number[] = [...at]
  let ticks = 1
  let left = count
  while (left && ticks < MAX_TICKS) {
    const queue = [...at.keys()].filter((i) => at[i] >= 0).sort((a, b) => field[at[a]] - field[at[b]])
    for (const i of queue) {
      if (at[i] === p.goal) {
        at[i] = -1
        left--
        continue
      }
      if (wait[i] > 0) {
        wait[i]--
        continue
      }
      // Take the best free neighbour that is still progress; otherwise stand still.
      neighbours(p, at[i], near)
      let best = Infinity
      let to = -1
      for (let k = 0; k < near.count; k++) {
        const cell = near.cells[k]
        if (field[cell] >= field[at[i]] || (cell !== p.goal && taken.has(cell))) continue
        const cost = near.dist[k] * p.cost[cell] + field[cell]
        if (cost < best) {
          best = cost
          to = cell
        }
      }
      if (to < 0) continue
      taken.delete(at[i])
      at[i] = to
      if (to !== p.goal) taken.add(to)
      wait[i] = to === p.goal ? 0 : p.cost[to] - 1
    }
    frames.push(...at)
    ticks++
  }

  return {
    kind: 'flow',
    length: FLOW_FIELD_STEPS + (ticks - 1) * FLOW_TICK,
    seconds: Math.min(24, 4 + ticks * 0.13),
    outcome: count ? 'found' : 'blocked',
    field: Float32Array.from(field),
    farthest,
    next,
    agents: count,
    ticks,
    positions: Int32Array.from(frames),
    explored: reachable.length + 1,
    separate,
  }
}
