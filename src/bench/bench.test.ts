import { expect, it } from 'vitest'
import { benchMap, entrants, quantile, summarise } from './bench'

it('works out quantiles', () => {
  expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5)
  expect(quantile([7], 0.9)).toBe(7)
})

it('scores every algorithm fairly', () => {
  for (const ground of ['ridges', 'terrain'] as const) {
    const scores = Array.from({ length: 12 }, (_, i) => benchMap(ground, 5, i, 0)).flat()
    const rows = summarise(scores)
    expect(rows.map((r) => r.algorithm)).toEqual(entrants(ground).map((a) => a.id))
    for (const id of ['astar', 'dijkstra', 'bidirectional']) {
      const mine = scores.filter((s) => s.algorithm === id)
      expect(mine.every((s) => Math.abs(s.cost! - 1) < 1e-6)).toBe(true)
    }
    expect(scores.filter((s) => s.algorithm !== 'theta' && s.cost !== null).every((s) => s.cost! > 1 - 1e-6)).toBe(true)
  }
})

it('gives the same maps for the same seed', () => {
  const plain = (i: number) => benchMap('ridges', 9, i, 0).map(({ cost, explored }) => [cost, explored])
  expect(plain(3)).toEqual(plain(3))
  expect(plain(3)).not.toEqual(plain(7))
})
