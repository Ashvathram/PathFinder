import { expect, it } from 'vitest'
import { cloneMap, createMap, WALL, WATER } from '../core/map'
import { TOUR, tourMap, type TourState } from './tour'

it('notices each task only once it has been done', () => {
  const map = tourMap(createMap(21, 15))
  const before: TourState = { map, race: false, finished: false, runs: 0 }
  const edited = (change: (m: typeof map) => void) => {
    const next = cloneMap(map)
    change(next)
    return { ...before, map: next }
  }
  const actions: Record<string, TourState> = {
    'Press Run': { ...before, runs: 1, finished: true },
    'Block the route': edited((m) => (m.terrain[3] = WALL)),
    'Slow it down instead': edited((m) => (m.terrain[3] = WATER)),
    'Move the goal': edited((m) => (m.goal = 5)),
    'Race two algorithms': { ...before, race: true },
  }
  const tasks = TOUR.filter((s) => s.done)
  expect(tasks.map((s) => s.title)).toEqual(Object.keys(actions))
  for (const step of tasks) {
    expect(step.done!(before, before)).toBe(false)
    expect(step.done!(actions[step.title], before)).toBe(true)
    expect(step.after).toBeTruthy()
  }
})
