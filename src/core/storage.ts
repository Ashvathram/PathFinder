import { ALGORITHMS, type AlgorithmId } from '../engine/registry'
import type { Options } from '../engine/run'
import type { Theme } from '../render/palette'
import { deserializeMap, serializeMap, type MapData } from './map'

const KEY = 'pathfinder.v1'

export interface Session {
  map: MapData
  algorithms: [AlgorithmId, AlgorithmId]
  race: boolean
  options: Options
  speed: number
}

export const DEFAULT_OPTIONS: Options = { diagonal: false, weight: 2, beam: 6, bestOrder: false }
export const SPEEDS = [0.25, 0.5, 1, 2, 4]

export function saveSession(session: Session) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...session, map: serializeMap(session.map) }))
  } catch {
    // Storage can be full or blocked; the app works without it.
  }
}

export function loadSession(): Session | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    const map = deserializeMap(raw?.map)
    if (!map) return null
    const known = (id: unknown, fallback: AlgorithmId) => ALGORITHMS.find((a) => a.id === id)?.id ?? fallback
    const between = (value: unknown, lo: number, hi: number, fallback: number) =>
      typeof value === 'number' && value >= lo && value <= hi ? value : fallback
    return {
      map,
      algorithms: [known(raw.algorithms?.[0], 'astar'), known(raw.algorithms?.[1], 'dijkstra')],
      race: raw.race === true,
      options: {
        diagonal: raw.options?.diagonal === true,
        weight: between(raw.options?.weight, 1, 5, DEFAULT_OPTIONS.weight),
        beam: Math.round(between(raw.options?.beam, 1, 30, DEFAULT_OPTIONS.beam)),
        bestOrder: raw.options?.bestOrder === true,
      },
      speed: SPEEDS.includes(raw.speed) ? raw.speed : 1,
    }
  } catch {
    return null
  }
}

const TOUR_KEY = 'pathfinder.tutorial'

export function tutorialSeen(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) === 'seen'
  } catch {
    return false
  }
}

export function markTutorialSeen() {
  try {
    localStorage.setItem(TOUR_KEY, 'seen')
  } catch {
    // It will simply be offered again.
  }
}

const THEME_KEY = 'pathfinder.theme'

export function loadTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // Fall through to the system preference.
  }
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function saveTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Not essential.
  }
}
