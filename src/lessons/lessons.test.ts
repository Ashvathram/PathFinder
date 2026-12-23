import { describe, expect, it } from 'vitest'
import { cloneMap, paint, WALL, WATER, type MapData } from '../core/map'
import { DEFAULT_OPTIONS } from '../core/storage'
import { solve } from '../engine/run'
import { LESSONS, type Step } from './lessons'

const step = (lesson: string, at: number) => LESSONS.find((l) => l.id === lesson)!.steps[at]
const run = (s: Step, map = s.map(), options = {}) =>
  s.algorithms.map((id) => solve(map, id, { ...DEFAULT_OPTIONS, ...s.options, ...options }))

const drawn = (map: MapData, kind: number, ...cells: [number, number][]) => {
  const next = cloneMap(map)
  cells.forEach(([x, y]) => paint(next, y * map.w + x, kind))
  return next
}
const column = (x: number, from: number, to: number): [number, number][] => Array.from({ length: to - from + 1 }, (_, i) => [x, from + i])
const row = (y: number, from: number, to: number): [number, number][] => column(y, from, to).map(([a, b]) => [b, a])

describe('lessons', () => {
  it('have no unsolvable or already finished steps', () => {
    for (const { steps } of LESSONS) {
      expect(steps).toHaveLength(3)
      for (const s of steps) {
        const map = s.map()
        const results = run(s, map)
        expect(results.every((r) => r.outcome === 'found')).toBe(true)
        if (s.task) expect(s.task.done(results, map)).toBe(false)
        if (s.ask) expect(s.ask.choices[s.ask.answer]).toBeTruthy()
      }
    }
  })

  it('spreading: breadth-first is shorter, and the task can be done', () => {
    const [b, d] = run(step('spreading', 1))
    expect(d.cost).toBeGreaterThan(b.cost)
    const open = step('spreading', 2)
    expect(run(open)[0].cost).toBe(16)
    const map = drawn(open.map(), WALL, ...column(10, 0, 9))
    expect(open.task!.done(run(open, map), map)).toBe(true)
  })

  it('costs: the lake is avoided, the swamp is walked through, and water can be worth it', () => {
    const lake = step('costs', 0)
    const map = lake.map()
    expect(run(lake)[0].path.every((c) => map.terrain[c] !== WATER)).toBe(true)
    const [b, d] = run(step('costs', 1))
    expect(b.path.length).toBeLessThan(d.path.length)
    expect(b.cost).toBeGreaterThan(d.cost)
    const swamp = step('costs', 1).map()
    expect(b.path.filter((c) => swamp.terrain[c]).length).toBeGreaterThan(4)
    const task = step('costs', 2)
    const flooded = drawn(task.map(), WATER, ...column(10, 0, 10))
    expect(task.task!.done(run(task, flooded), flooded)).toBe(true)
  })

  it('astar: explores less for the same cost, until the map misleads it', () => {
    const [a, d] = run(step('astar', 1))
    expect(a.cost).toBe(d.cost)
    expect(a.expanded).toBeLessThan(d.expanded * 0.75)
    const first = step('astar', 0)
    const map = first.map()
    // "Mostly on the goal's side of the start."
    const trace = run(first)[0].trace
    const explored = [...trace.cell].filter((_, i) => trace.kind[i] === trace.kind[0])
    expect(explored.filter((c) => c % map.w >= map.start % map.w).length).toBeGreaterThan(explored.length * 0.7)
    const task = step('astar', 2)
    const misled = drawn(task.map(), WALL, ...column(16, 0, 9))
    expect(task.task!.done(run(task, misled), misled)).toBe(true)
  })

  it('greedy: best in the open, worse in a cup', () => {
    const [r] = run(step('greedy', 0))
    expect(r.cost).toBe(r.bestCost)
    expect(r.expanded).toBeLessThan(20)
    const [g, a] = run(step('greedy', 1))
    expect(g.cost).toBeGreaterThan(a.cost)
    const task = step('greedy', 2)
    const trap = drawn(task.map(), WALL, ...column(11, 0, 9), ...row(0, 5, 11), ...row(9, 5, 11))
    expect(task.task!.done(run(task, trap), trap)).toBe(true)
  })

  it('weight: promises hold, and the slider reaches a worse route', () => {
    const [w, a] = run(step('weight', 1))
    expect(w.cost).toBeGreaterThan(a.cost)
    expect(w.cost).toBeLessThan(a.cost * 1.5)
    expect(w.expanded).toBeLessThan(a.expanded)
    const task = step('weight', 2)
    const map = task.map()
    const at = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].filter((weight) => task.task!.done(run(task, map, { weight }), map))
    expect(at.length).toBeGreaterThan(0)
    expect(at[0]).toBeGreaterThan(1)
  })
})
