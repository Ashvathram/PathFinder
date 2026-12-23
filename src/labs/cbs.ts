import type { MapData } from '../core/map'
import { createRng } from '../core/rng'
import { neighbourBuffer, neighbours } from '../engine/grid'
import { Heap } from '../engine/heap'
import type { Problem } from '../engine/types'
import { CBS_MOVE, CBS_ROUND, type CbsResult, type LabOptions } from './types'

const MAX_PLANS = 1500
const MAX_WORK = 4_000_000
const SHOWN = 40

/** Agent `agent` may not be on `cell` at `time`, or, with `from`, may not step from there to `cell`. */
interface Rule {
  agent: number
  cell: number
  time: number
  from: number
}

type Clash = { a: number; b: number; cell: number; time: number; from: number }

interface Plan {
  rules: Rule[]
  paths: number[][]
  cost: number
  clashes: number
  clash: Clash | null
}

function stepsTo(p: Problem, goal: number): Int32Array {
  const steps = new Int32Array(p.w * p.h).fill(-1)
  const near = neighbourBuffer()
  const queue = [goal]
  steps[goal] = 0
  for (const cell of queue) {
    neighbours(p, cell, near)
    for (let i = 0; i < near.count; i++) {
      if (steps[near.cells[i]] >= 0) continue
      steps[near.cells[i]] = steps[cell] + 1
      queue.push(near.cells[i])
    }
  }
  return steps
}

const place = (path: number[], time: number) => path[Math.min(time, path.length - 1)]

function findClashes(paths: number[][]): { count: number; first: Clash | null } {
  let count = 0
  let first: Clash | null = null
  const end = Math.max(...paths.map((path) => path.length))
  for (let time = 0; time < end; time++) {
    for (let a = 0; a < paths.length; a++) {
      for (let b = a + 1; b < paths.length; b++) {
        const cell = place(paths[a], time)
        if (cell === place(paths[b], time)) {
          count++
          first ??= { a, b, cell, time, from: -1 }
        } else if (time && cell === place(paths[b], time - 1) && place(paths[a], time - 1) === place(paths[b], time)) {
          count++
          first ??= { a, b, cell, time, from: place(paths[a], time - 1) }
        }
      }
    }
  }
  return { count, first }
}

/** Fewest moves for every traveller in total, with nobody sharing a cell or swapping places. */
export function planTeam(p: Problem, agents: { start: number; goal: number }[]) {
  const size = p.w * p.h
  const guides = agents.map(({ goal }) => stepsTo(p, goal))
  let work = 0

  /** A* through space and time, where waiting is a move. */
  const route = (agent: number, rules: Rule[]): number[] | null => {
    const { start, goal } = agents[agent]
    const steps = guides[agent]
    if (steps[start] < 0) return null
    const own = rules.filter((r) => r.agent === agent)
    const banned = new Set(own.map((r) => `${r.cell},${r.time},${r.from}`))
    const lastRule = Math.max(0, ...own.map((r) => r.time))
    // It must be able to stay at its goal, so it can't settle before its last ban there.
    const settle = Math.max(0, ...own.filter((r) => r.cell === goal && r.from < 0).map((r) => r.time + 1))
    const horizon = lastRule + size + 1
    const parent = new Map<number, number>([[start, -1]])
    const near = neighbourBuffer()
    const frontier = new Heap()
    frontier.push(start, steps[start], steps[start])
    while (frontier.size) {
      const state = frontier.pop()
      work++
      const cell = state % size
      const time = (state - cell) / size
      if (cell === goal && time >= settle) {
        const path: number[] = []
        for (let s = state; s >= 0; s = parent.get(s)!) path.push(s % size)
        return path.reverse()
      }
      if (time >= horizon || work > MAX_WORK) continue
      neighbours(p, cell, near)
      for (let i = 0; i <= near.count; i++) {
        const to = i < near.count ? near.cells[i] : cell
        const next = (time + 1) * size + to
        if (parent.has(next) || banned.has(`${to},${time + 1},-1`) || banned.has(`${to},${time + 1},${cell}`)) continue
        parent.set(next, state)
        frontier.push(next, time + 1 + steps[to], steps[to])
      }
    }
    return null
  }

  const examined: Plan[] = []
  const first = agents.map((_, i) => route(i, []))
  if (first.some((path) => !path)) return { solution: null, examined, blocked: true }
  const plans: Plan[] = []
  const open = new Heap()
  const add = (rules: Rule[], paths: number[][]) => {
    const { count, first: clash } = findClashes(paths)
    const cost = paths.reduce((sum, path) => sum + path.length - 1, 0)
    plans.push({ rules, paths, cost, clashes: count, clash })
    open.push(plans.length - 1, cost, count)
  }
  add([], first as number[][])
  while (open.size && examined.length < MAX_PLANS && work < MAX_WORK) {
    const plan = plans[open.pop()]
    examined.push(plan)
    if (!plan.clash) return { solution: plan, examined, blocked: false }
    const { a, b, cell, time, from } = plan.clash
    // One of the two has to give way, so try it both ways.
    for (const rule of [
      { agent: a, cell, time, from },
      { agent: b, cell: from < 0 ? cell : from, time, from: from < 0 ? -1 : cell },
    ]) {
      const rules = [...plan.rules, rule]
      const path = route(rule.agent, rules)
      if (path && work < MAX_WORK) add(rules, plan.paths.map((old, i) => (i === rule.agent ? path : old)))
    }
  }
  return { solution: null, examined, blocked: false }
}

/** The map's own pins make the first traveller; the rest cross the middle from random places. */
function pickAgents(p: Problem, options: LabOptions) {
  const rng = createRng(options.seed)
  const steps = stepsTo(p, p.goal)
  const free = [...steps.keys()].filter((c) => steps[c] >= 0 && c !== p.start && c !== p.goal)
  const agents = [{ start: p.start, goal: p.goal }]
  const used = new Set([p.start, p.goal])
  const gap = (a: number, b: number) => Math.abs((a % p.w) - (b % p.w)) + Math.abs(Math.floor(a / p.w) - Math.floor(b / p.w))
  for (let tries = 0; agents.length < options.team && tries < 400 && free.length; tries++) {
    const start = free[Math.floor(rng() * free.length)]
    const mirror = p.w * p.h - 1 - start
    const goal = free.reduce((best, c) => (gap(c, mirror) < gap(best, mirror) ? c : best))
    if (used.has(start) || used.has(goal) || start === goal) continue
    if (gap(start, goal) < (p.w + p.h) / (tries < 200 ? 3 : 8)) continue
    used.add(start).add(goal)
    agents.push({ start, goal })
  }
  return agents
}

export function runCbs(_map: MapData, base: Problem, options: LabOptions): CbsResult {
  // Everyone takes one step per turn, whatever the ground.
  const p: Problem = { ...base, diagonal: false, cost: base.cost.map((c) => (c === Infinity ? c : 1)) }
  const agents = pickAgents(p, options)
  const { solution, examined, blocked } = planTeam(p, agents)
  const shown = examined.length > SHOWN ? [...examined.slice(0, SHOWN - 1), examined[examined.length - 1]] : examined
  const makespan = solution ? Math.max(...solution.paths.map((path) => path.length - 1)) : 0
  return {
    kind: 'cbs',
    length: Math.max(1, shown.length * CBS_ROUND + makespan * CBS_MOVE),
    seconds: Math.min(8, shown.length * 0.45) + makespan * 0.2 + 1,
    outcome: solution ? 'found' : blocked ? 'blocked' : 'gave-up',
    agents,
    rounds: shown.map(({ paths, clash }) => ({ paths, clash: clash && { a: clash.a, b: clash.b, cell: clash.cell, time: clash.time } })),
    examined: examined.length,
    cost: solution?.cost ?? 0,
    selfish: examined[0]?.cost ?? 0,
    makespan,
  }
}
