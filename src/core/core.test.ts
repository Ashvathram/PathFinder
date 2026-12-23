import { describe, expect, it } from 'vitest'
import { costsFrom } from '../engine/order'
import { toProblem } from '../engine/run'
import { generate, GENERATORS } from './generate'
import { History } from './history'
import { createMap, deserializeMap, paint, serializeMap, toggleWaypoint, WALL } from './map'

describe('generators', () => {
  for (const { id } of GENERATORS) {
    it(`${id}: always leaves a way through and is repeatable`, () => {
      for (const [w, h] of [[41, 25], [18, 34], [30, 30]]) {
        for (let seed = 0; seed < 25; seed++) {
          const base = createMap(w, h)
          base.waypoints = [w * 3 + 2, w * (h - 2) + 4]
          const map = generate(base, id, seed)
          const costs = costsFrom(toProblem(map, { diagonal: false, weight: 1, beam: 1, bestOrder: false }), map.start)
          for (const pin of [map.goal, ...map.waypoints]) expect(costs[pin]).toBeLessThan(Infinity)
          expect(generate(base, id, seed).terrain).toEqual(map.terrain)
          expect(map.terrain.some((t) => t === WALL)).toBe(true)
        }
      }
    })
  }
})

describe('saved maps', () => {
  it('survive a round trip', () => {
    const map = generate(createMap(33, 21), 'terrain', 5)
    toggleWaypoint(map, [...map.terrain.keys()].find((c) => map.terrain[c] !== WALL)!)
    expect(deserializeMap(JSON.parse(JSON.stringify(serializeMap(map))))).toEqual(map)
  })

  it('rejects damaged data', () => {
    const good = serializeMap(createMap(10, 10))
    for (const bad of [
      null, 'x', {}, { ...good, v: 2 }, { ...good, t: '99.0' }, { ...good, t: '100.9' }, { ...good, t: 'a.b' },
      { ...good, t: '100.5' }, { ...good, s: 100 }, { ...good, g: good.s }, { ...good, w: 1e9 }, { ...good, p: ['1'] },
    ]) {
      expect(deserializeMap(bad)).toBeNull()
    }
  })
})

describe('editing', () => {
  it('never buries a pin under a ridge', () => {
    const map = createMap(10, 10)
    expect(paint(map, map.start, WALL)).toBe(false)
    expect(toggleWaypoint(map, map.goal)).toBe(false)
  })

  it('undoes, redoes and forgets the future after a new change', () => {
    const history = new History<number>(2)
    history.push(1)
    history.push(2)
    history.push(3)
    expect(history.undo(4)).toBe(3)
    expect(history.redo(3)).toBe(4)
    expect(history.undo(4)).toBe(3)
    expect(history.undo(3)).toBe(2)
    expect(history.canUndo).toBe(false)
    history.push(9)
    expect(history.canRedo).toBe(false)
  })
})
