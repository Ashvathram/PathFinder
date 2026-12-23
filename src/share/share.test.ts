import { describe, expect, it } from 'vitest'
import { generate, GENERATORS } from '../core/generate'
import { createMap, WALL } from '../core/map'
import { DEFAULT_OPTIONS, type Session } from '../core/storage'
import { loadRuns, withRun } from '../account/localRuns'
import { routeCost, walk } from '../daily/walk'
import { DEFAULT_LAB_OPTIONS } from '../labs/types'
import { codeInHash, decodeSession, encodeSession } from './code'

const session = (map = createMap(25, 17)): Session => ({
  map, algorithms: ['theta', 'beam'], race: true, options: { ...DEFAULT_OPTIONS, diagonal: true, weight: 3.5 },
  speed: 1, lab: 'ants', labOptions: { ...DEFAULT_LAB_OPTIONS, seed: 4_000_000_000, ants: 35 },
})

describe('share codes', () => {
  it('carry a whole setup, on every kind of map', async () => {
    for (const { id } of GENERATORS) {
      const original = session(generate(createMap(25, 17), id, 9))
      original.map.waypoints.push(original.map.terrain.findIndex((t, i) => t !== WALL && i !== original.map.start && i !== original.map.goal))
      expect(await decodeSession(await encodeSession(original))).toEqual(original)
    }
  })

  it('fit in a link even for the largest maps', async () => {
    for (const { id } of GENERATORS) {
      const code = await encodeSession(session(generate(createMap(121, 81), id, 3)))
      expect(code).toMatch(/^[\w-]{8,}$/)
      // The server's limit is 12,000.
      expect(code.length).toBeLessThan(8000)
      expect(codeInHash(`#m=${code}`)).toBe(code)
    }
  })

  it('turn away anything malformed', async () => {
    const good = await encodeSession(session())
    for (const bad of ['', 'x', '!!!!', good.slice(0, 40), good.slice(5), 'AAAAAAAAAAAA']) expect(await decodeSession(bad)).toBeNull()
    expect(codeInHash('#m=<img>')).toBeNull()
    expect(codeInHash('#other')).toBeNull()
  })

  it('refuse to unpack something enormous', async () => {
    const bomb = await new Response(new Blob([new Uint8Array(30_000_000)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()
    const code = btoa(Array.from(new Uint8Array(bomb), (b) => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
    expect(await decodeSession(code)).toBeNull()
  })
})

describe('local history', () => {
  const run = (id: string, code = id) => ({ id, code, title: 'A*', detail: '', at: '2026-01-01T00:00:00Z' })
  it('keeps the newest 50 and ignores repeats', () => {
    let runs = withRun([], run('a'))
    expect(withRun(runs, run('b', 'a'))).toBe(runs)
    for (let i = 0; i < 60; i++) runs = withRun(runs, run(`r${i}`))
    expect([runs.length, runs[0].id]).toEqual([50, 'r59'])
  })
  it('starts empty where storage is unavailable', () => expect(loadRuns()).toEqual([]))
})

describe('drawing the daily route', () => {
  const map = createMap(9, 9)
  const { start, goal } = map
  it('fills in the steps, stops at the goal and can be rubbed out', () => {
    const route = walk(map, [start], goal + 1)
    expect(route[route.length - 1]).toBe(goal)
    expect(walk(map, route, goal + 1)).toBe(route)
    expect(walk(map, route, route[2])).toEqual(route.slice(0, 3))
    expect(routeCost(map, route)).toBe(route.length - 1)
  })
  it('always makes legal steps, however wildly it is dragged', () => {
    const wild = generate(createMap(19, 15), 'scatter', 4)
    let route = [wild.start]
    for (let i = 1; i < 3000; i++) {
      route = walk(wild, route, (i * 7919) % wild.terrain.length)
      expect(new Set(route).size).toBe(route.length)
      expect(route[0]).toBe(wild.start)
      for (let k = 1; k < route.length; k++) {
        const [a, b] = [route[k - 1], route[k]]
        expect(Math.abs((a % 19) - (b % 19)) + Math.abs(Math.floor(a / 19) - Math.floor(b / 19))).toBe(1)
        expect(wild.terrain[b]).not.toBe(WALL)
      }
      if (route[route.length - 1] === wild.goal) route = [wild.start]
    }
  })
})
