import { cloneMap, GRASS, isPin, OPEN, SAND, SWAMP, WALL, WATER, type MapData } from './map'
import { createRng, type Rng } from './rng'

export type GeneratorId = 'terrain' | 'maze' | 'division' | 'caves' | 'scatter'

export const GENERATORS: readonly { id: GeneratorId; name: string; blurb: string }[] = [
  { id: 'terrain', name: 'Rolling terrain', blurb: 'Lakes, swamps and ridges' },
  { id: 'caves', name: 'Caves', blurb: 'Rounded chambers and passages' },
  { id: 'maze', name: 'Winding maze', blurb: 'One long, twisting route' },
  { id: 'division', name: 'Chambers', blurb: 'Straight ridges with gaps' },
  { id: 'scatter', name: 'Scattered rocks', blurb: 'Random obstacles' },
]

/** Fill a map with generated terrain, keeping its pins and always leaving a way between them. */
export function generate(map: MapData, id: GeneratorId, seed: number): MapData {
  const next = cloneMap(map)
  const rng = createRng(seed)
  next.terrain.fill(OPEN)
  if (id === 'terrain') terrain(next, rng)
  else if (id === 'caves') caves(next, rng)
  else if (id === 'maze') maze(next, rng)
  else if (id === 'division') division(next, rng)
  else for (let i = 0; i < next.terrain.length; i++) if (rng() < 0.28) next.terrain[i] = WALL

  for (const pin of [next.start, next.goal, ...next.waypoints]) {
    if (next.terrain[pin] === WALL) next.terrain[pin] = OPEN
  }
  for (const pin of [next.goal, ...next.waypoints]) connect(next, next.start, pin)
  return next
}

/** Smoothed random noise between 0 and 1, layered at several scales. */
function noise(rng: Rng, w: number, h: number, scale: number): (x: number, y: number) => number {
  const layers = [1, 2, 4].map((k) => {
    const size = scale / k
    const cols = Math.ceil(w / size) + 2
    const values = Float32Array.from({ length: cols * (Math.ceil(h / size) + 2) }, rng)
    return { size, cols, values, strength: 1 / k }
  })
  const smooth = (t: number) => t * t * (3 - 2 * t)
  return (x, y) => {
    let sum = 0
    let total = 0
    for (const { size, cols, values, strength } of layers) {
      const cx = Math.floor(x / size)
      const cy = Math.floor(y / size)
      const fx = smooth(x / size - cx)
      const fy = smooth(y / size - cy)
      const at = cy * cols + cx
      const top = values[at] * (1 - fx) + values[at + 1] * fx
      const bottom = values[at + cols] * (1 - fx) + values[at + cols + 1] * fx
      sum += strength * (top * (1 - fy) + bottom * fy)
      total += strength
    }
    return sum / total
  }
}

function terrain(map: MapData, rng: Rng) {
  const scale = Math.max(7, Math.min(map.w, map.h) / 2.6)
  const heightAt = noise(rng, map.w, map.h, scale)
  const wetness = noise(rng, map.w, map.h, scale * 0.8)
  const cells = map.terrain.length
  const heights = Float32Array.from({ length: cells }, (_, i) => heightAt(i % map.w, Math.floor(i / map.w)))
  const sorted = heights.slice().sort()
  // Cutting by rank keeps the mix of water, plains and ridges steady from seed to seed.
  const level = (share: number) => sorted[Math.floor(share * (cells - 1))]
  const [lake, beach, plain, hills] = [level(0.13), level(0.21), level(0.58), level(0.83)]
  for (let i = 0; i < cells; i++) {
    const height = heights[i]
    const wet = wetness(i % map.w, Math.floor(i / map.w))
    map.terrain[i] =
      height < lake ? WATER
      : height < beach ? (wet > 0.52 ? SWAMP : SAND)
      : height < plain ? (wet > 0.6 ? SWAMP : OPEN)
      : height < hills ? (wet > 0.42 ? GRASS : OPEN)
      : WALL
  }
}

function caves(map: MapData, rng: Rng) {
  const { w, h } = map
  let cells = Uint8Array.from(map.terrain, () => (rng() < 0.44 ? 1 : 0))
  for (let pass = 0; pass < 5; pass++) {
    const before = cells
    cells = before.map((_, i) => {
      const x = i % w
      const y = Math.floor(i / w)
      let rocks = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || before[ny * w + nx]) rocks++
        }
      }
      return rocks >= 5 ? 1 : 0
    })
  }
  cells.forEach((rock, i) => (map.terrain[i] = rock ? WALL : OPEN))
}

function shuffle<T>(rng: Rng, items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}

/** Recursive backtracker, kept on an explicit stack. */
function maze(map: MapData, rng: Rng) {
  const { w, h, terrain } = map
  terrain.fill(WALL)
  const stack: [number, number][] = [[1, 1]]
  terrain[w + 1] = OPEN
  while (stack.length) {
    const [x, y] = stack[stack.length - 1]
    const step = shuffle(rng, [[0, -2], [2, 0], [0, 2], [-2, 0]]).find(([dx, dy]) => {
      const nx = x + dx
      const ny = y + dy
      return nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && terrain[ny * w + nx] === WALL
    })
    if (!step) {
      stack.pop()
      continue
    }
    const [dx, dy] = step
    terrain[(y + dy / 2) * w + x + dx / 2] = OPEN
    terrain[(y + dy) * w + x + dx] = OPEN
    stack.push([x + dx, y + dy])
  }
  // A few extra gaps create loops, so algorithms have real choices to make.
  for (let n = Math.floor((w * h) / 60); n > 0; n--) {
    const x = 1 + Math.floor(rng() * (w - 2))
    const y = 1 + Math.floor(rng() * (h - 2))
    if ((x % 2 === 0) !== (y % 2 === 0)) terrain[y * w + x] = OPEN
  }
}

function division(map: MapData, rng: Rng) {
  const { w, h, terrain } = map
  const split = (x0: number, y0: number, x1: number, y1: number) => {
    const width = x1 - x0 + 1
    const height = y1 - y0 + 1
    if (width < 5 || height < 5) return
    const vertical = width === height ? rng() < 0.5 : width > height
    // Walls sit on odd offsets and gaps on even ones, so a wall never seals an earlier gap.
    const odd = (lo: number, hi: number) => {
      const first = lo % 2 ? lo : lo + 1
      return first + 2 * Math.floor(rng() * (Math.floor((hi - first) / 2) + 1))
    }
    const even = (lo: number, hi: number) => {
      const first = lo % 2 ? lo + 1 : lo
      return first + 2 * Math.floor(rng() * (Math.floor((hi - first) / 2) + 1))
    }
    if (vertical) {
      const x = odd(x0 + 1, x1 - 1)
      for (let y = y0; y <= y1; y++) terrain[y * w + x] = WALL
      terrain[even(y0, y1) * w + x] = OPEN
      split(x0, y0, x - 1, y1)
      split(x + 1, y0, x1, y1)
    } else {
      const y = odd(y0 + 1, y1 - 1)
      for (let x = x0; x <= x1; x++) terrain[y * w + x] = WALL
      terrain[y * w + even(x0, x1)] = OPEN
      split(x0, y0, x1, y - 1)
      split(x0, y + 1, x1, y1)
    }
  }
  split(0, 0, w - 1, h - 1)
}

/** Open the fewest ridge cells needed to join two pins. Straight moves only, so it works either way. */
function connect(map: MapData, from: number, to: number) {
  const { w, h, terrain } = map
  const dug = new Int32Array(w * h).fill(-1)
  const parent = new Int32Array(w * h).fill(-1)
  // Breadth-first by number of ridges crossed.
  let ring = [from]
  dug[from] = 0
  for (let depth = 0; ring.length; depth++) {
    const later: number[] = []
    for (let head = 0; head < ring.length; head++) {
      const cell = ring[head]
      if (dug[cell] !== depth) continue
      const x = cell % w
      for (const next of [cell - w, cell + w, x > 0 ? cell - 1 : -1, x < w - 1 ? cell + 1 : -1]) {
        if (next < 0 || next >= w * h) continue
        const cost = depth + (terrain[next] === WALL ? 1 : 0)
        if (dug[next] >= 0 && dug[next] <= cost) continue
        dug[next] = cost
        parent[next] = cell
        ;(cost === depth ? ring : later).push(next)
      }
    }
    ring = later
  }
  for (let cell = to; cell >= 0; cell = parent[cell]) {
    if (terrain[cell] === WALL && !isPin(map, cell)) terrain[cell] = OPEN
  }
}
