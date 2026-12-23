import { Heap } from './heap'
import { neighbourBuffer, neighbours } from './grid'
import type { Problem } from './types'

/** Cheapest cost from one cell to every other. */
export function costsFrom(p: Problem, source: number): Float64Array {
  const g = new Float64Array(p.w * p.h).fill(Infinity)
  const near = neighbourBuffer()
  const frontier = new Heap()
  g[source] = 0
  frontier.push(source, 0)
  while (frontier.size) {
    const key = frontier.peekKey()
    const cell = frontier.pop()
    if (key > g[cell]) continue
    neighbours(p, cell, near)
    for (let i = 0; i < near.count; i++) {
      const cost = key + near.dist[i] * p.cost[near.cells[i]]
      if (cost < g[near.cells[i]]) {
        g[near.cells[i]] = cost
        frontier.push(near.cells[i], cost)
      }
    }
  }
  return g
}

const EXACT_LIMIT = 11

/** Best order to visit waypoints between a fixed start and goal: exact for small sets, approximate beyond. */
export function orderWaypoints(p: Problem, waypoints: number[]): { order: number[]; exact: boolean } {
  const n = waypoints.length
  if (n < 2) return { order: [...waypoints], exact: true }
  const fromStart = costsFrom(p, p.start)
  const from = waypoints.map((w) => costsFrom(p, w))
  const first = waypoints.map((w) => fromStart[w])
  const between = from.map((costs) => waypoints.map((w) => costs[w]))
  const last = from.map((costs) => costs[p.goal])
  // If something can't be reached, no order helps.
  if ([...first, ...last].some((c) => c === Infinity)) return { order: [...waypoints], exact: true }
  const exact = n <= EXACT_LIMIT
  const tour = exact ? heldKarp(first, between, last) : twoOpt(first, between, last)
  return { order: tour.map((i) => waypoints[i]), exact }
}

function heldKarp(first: number[], between: number[][], last: number[]): number[] {
  const n = first.length
  const full = (1 << n) - 1
  const cost = new Float64Array((full + 1) * n).fill(Infinity)
  const previous = new Int8Array((full + 1) * n).fill(-1)
  for (let i = 0; i < n; i++) cost[(1 << i) * n + i] = first[i]
  for (let mask = 1; mask <= full; mask++) {
    for (let i = 0; i < n; i++) {
      const base = cost[mask * n + i]
      if (base === Infinity) continue
      for (let j = 0; j < n; j++) {
        if (mask & (1 << j)) continue
        const at = (mask | (1 << j)) * n + j
        if (base + between[i][j] < cost[at]) {
          cost[at] = base + between[i][j]
          previous[at] = i
        }
      }
    }
  }
  let end = 0
  for (let i = 1; i < n; i++) if (cost[full * n + i] + last[i] < cost[full * n + end] + last[end]) end = i
  const tour: number[] = []
  for (let mask = full, i = end; i >= 0; ) {
    tour.push(i)
    const before = previous[mask * n + i]
    mask ^= 1 << i
    i = before
  }
  return tour.reverse()
}

function twoOpt(first: number[], between: number[][], last: number[]): number[] {
  const n = first.length
  const total = (tour: number[]) =>
    tour.reduce((sum, at, i) => sum + (i ? between[tour[i - 1]][at] : first[at]), 0) + last[tour[n - 1]]
  const left = new Set(first.keys())
  let tour: number[] = []
  while (left.size) {
    const costs = tour.length ? between[tour[tour.length - 1]] : first
    const next = [...left].reduce((a, b) => (costs[b] < costs[a] ? b : a))
    tour.push(next)
    left.delete(next)
  }
  for (let improved = true; improved; ) {
    improved = false
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const flipped = [...tour.slice(0, i), ...tour.slice(i, j + 1).reverse(), ...tour.slice(j + 1)]
        if (total(flipped) < total(tour) - 1e-9) {
          tour = flipped
          improved = true
        }
      }
    }
  }
  return tour
}
