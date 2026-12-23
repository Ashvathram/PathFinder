import { ALGORITHMS, type AlgorithmId } from '../engine/registry'
import type { Options } from '../engine/run'
import { LABS } from '../labs/catalogue'
import { DEFAULT_LAB_OPTIONS, type LabId, type LabOptions } from '../labs/types'
import type { Theme } from '../render/palette'
import { deserializeMap, serializeMap, type MapData } from './map'

const KEY = 'pathfinder.v1'

export interface Session {
  map: MapData
  algorithms: [AlgorithmId, AlgorithmId]
  race: boolean
  options: Options
  speed: number
  /** The specialist mode in use, if any. */
  lab: LabId | null
  labOptions: LabOptions
}

export const DEFAULT_OPTIONS: Options = { diagonal: false, weight: 2, beam: 6, bestOrder: false }
export const SPEEDS = [0.25, 0.5, 1, 2, 4]

export const packSession = (session: Session) => ({ ...session, map: serializeMap(session.map) })

export function saveSession(session: Session) {
  try {
    localStorage.setItem(KEY, JSON.stringify(packSession(session)))
  } catch {
    // Storage can be full or blocked; the app works without it.
  }
}

export function hasSession(): boolean {
  try {
    return localStorage.getItem(KEY) !== null
  } catch {
    return false
  }
}

export function loadSession(): Session | null {
  try {
    return parseSession(localStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}

/** Reads a packed session, replacing any setting that makes no sense. Null if the map itself is unusable. */
export function parseSession(json: string): Session | null {
  try {
    const raw = JSON.parse(json)
    const map = deserializeMap(raw?.map)
    if (!map) return null
    const known = (id: unknown, fallback: AlgorithmId) => ALGORITHMS.find((a) => a.id === id)?.id ?? fallback
    const between = (value: unknown, lo: number, hi: number, fallback: number) =>
      typeof value === 'number' && value >= lo && value <= hi ? value : fallback
    const labOptions = { ...DEFAULT_LAB_OPTIONS }
    for (const { sliders } of LABS) {
      for (const { key, min, max } of sliders) labOptions[key] = between(raw.labOptions?.[key], min, max, labOptions[key])
    }
    if (raw.labOptions?.surprises === false) labOptions.surprises = false
    labOptions.seed = between(raw.labOptions?.seed, 0, 2 ** 32, labOptions.seed)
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
      lab: LABS.find((l) => l.id === raw.lab)?.id ?? null,
      labOptions,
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
