export const OPEN = 0
export const GRASS = 1
export const SAND = 2
export const SWAMP = 3
export const WATER = 4
export const WALL = 5

export interface TerrainInfo {
  name: string
  cost: number
}

/** Indexed by terrain id. Cost is what you pay to enter a cell; the cheapest is 1. */
export const TERRAIN: readonly TerrainInfo[] = [
  { name: 'Open ground', cost: 1 },
  { name: 'Grass', cost: 2 },
  { name: 'Sand', cost: 3 },
  { name: 'Swamp', cost: 5 },
  { name: 'Water', cost: 8 },
  { name: 'Ridge', cost: Infinity },
]

export interface MapData {
  w: number
  h: number
  terrain: Uint8Array
  start: number
  goal: number
  waypoints: number[]
}

export function createMap(w: number, h: number): MapData {
  const row = Math.floor(h / 2)
  // On tall (phone) maps the journey runs top to bottom.
  const tall = h > w
  const column = Math.floor(w / 2)
  return {
    w,
    h,
    terrain: new Uint8Array(w * h),
    start: tall ? Math.floor(h * 0.12) * w + column : row * w + Math.floor(w * 0.12),
    goal: tall ? Math.floor(h * 0.88) * w + column : row * w + Math.floor(w * 0.88),
    waypoints: [],
  }
}

export function cloneMap(map: MapData): MapData {
  return { ...map, terrain: map.terrain.slice(), waypoints: [...map.waypoints] }
}

export function isPin(map: MapData, cell: number): boolean {
  return cell === map.start || cell === map.goal || map.waypoints.includes(cell)
}

/** Paint one cell. Pins never sit under a ridge, so painting one there is ignored. */
export function paint(map: MapData, cell: number, terrain: number): boolean {
  if (map.terrain[cell] === terrain) return false
  if (terrain === WALL && isPin(map, cell)) return false
  map.terrain[cell] = terrain
  return true
}

export type PinRef = { kind: 'start' } | { kind: 'goal' } | { kind: 'waypoint'; index: number }

export function pinAt(map: MapData, cell: number): PinRef | null {
  if (cell === map.start) return { kind: 'start' }
  if (cell === map.goal) return { kind: 'goal' }
  const index = map.waypoints.indexOf(cell)
  return index >= 0 ? { kind: 'waypoint', index } : null
}

export function movePin(map: MapData, pin: PinRef, cell: number): boolean {
  if (map.terrain[cell] === WALL || isPin(map, cell)) return false
  if (pin.kind === 'start') map.start = cell
  else if (pin.kind === 'goal') map.goal = cell
  else map.waypoints[pin.index] = cell
  return true
}

export const MAX_WAYPOINTS = 14

export function toggleWaypoint(map: MapData, cell: number): boolean {
  const index = map.waypoints.indexOf(cell)
  if (index >= 0) {
    map.waypoints.splice(index, 1)
    return true
  }
  if (isPin(map, cell) || map.terrain[cell] === WALL || map.waypoints.length >= MAX_WAYPOINTS) return false
  map.waypoints.push(cell)
  return true
}

/** True when every passable cell costs the same to enter. */
export function isUniform(map: MapData): boolean {
  return map.terrain.every((t) => t === OPEN || t === WALL)
}

export interface SavedMap {
  v: 1
  w: number
  h: number
  /** Run-length encoded terrain: "count.terrain" pairs joined by commas. */
  t: string
  s: number
  g: number
  p: number[]
}

export function serializeMap(map: MapData): SavedMap {
  const runs: string[] = []
  for (let i = 0; i < map.terrain.length; ) {
    let j = i
    while (j < map.terrain.length && map.terrain[j] === map.terrain[i]) j++
    runs.push(`${j - i}.${map.terrain[i]}`)
    i = j
  }
  return { v: 1, w: map.w, h: map.h, t: runs.join(','), s: map.start, g: map.goal, p: [...map.waypoints] }
}

/** Returns null for anything malformed, since saved data can be edited or out of date. */
export function deserializeMap(value: unknown): MapData | null {
  if (typeof value !== 'object' || value === null) return null
  const saved = value as Partial<SavedMap>
  const { w, h, t, s, g, p } = saved
  if (saved.v !== 1 || typeof t !== 'string' || !Array.isArray(p)) return null
  if (!Number.isInteger(w) || !Number.isInteger(h) || w! < 5 || h! < 5 || w! > 300 || h! > 300) return null
  const size = w! * h!
  const terrain = new Uint8Array(size)
  let at = 0
  for (const run of t.split(',')) {
    const [count, id] = run.split('.').map(Number)
    if (!Number.isInteger(count) || count < 1 || !TERRAIN[id] || at + count > size) return null
    terrain.fill(id, at, at + count)
    at += count
  }
  const pins = [s, g, ...p] as number[]
  const valid = pins.every((c) => Number.isInteger(c) && c >= 0 && c < size && terrain[c] !== WALL)
  if (at !== size || !valid || new Set(pins).size !== pins.length || p.length > MAX_WAYPOINTS) return null
  return { w: w!, h: h!, terrain, start: s!, goal: g!, waypoints: [...p] }
}
