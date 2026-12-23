import { OPEN, WALL, type MapData } from '../core/map'
import { learnAt } from '../labs/describe'
import { dstarAt } from '../labs/dstar'
import {
  CBS_MOVE, CBS_ROUND, FLOW_FIELD_STEPS, FLOW_TICK,
  type CbsResult, type DstarResult, type FlowResult, type LabResult, type LearnResult, type RrtResult,
} from '../labs/types'
import { ramp, type Palette } from './palette'

type Point = [number, number]

interface Pen {
  ctx: CanvasRenderingContext2D
  map: MapData
  palette: Palette
  /** Cell size. */
  s: number
}

const centre = ({ map, s }: Pen, cell: number): Point => [((cell % map.w) + 0.5) * s, (Math.floor(cell / map.w) + 0.5) * s]

const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

const SHADES = 48
const shadeCache = new WeakMap<Palette, string[]>()

/** Colour strings are slow to build for every cell of every frame, so they are made once. */
function shades(palette: Palette): string[] {
  let list = shadeCache.get(palette)
  if (!list) {
    list = Array.from({ length: SHADES }, (_, i) => `rgb(${ramp(palette.ink[0], i / (SHADES - 1)).join(', ')})`)
    shadeCache.set(palette, list)
  }
  return list
}

/** Ink over a cell, shrinking on terrain so the ground stays visible. */
function tint({ ctx, map, palette, s }: Pen, cell: number, t: number, alpha = palette.inkAlpha) {
  const x = (cell % map.w) * s
  const y = Math.floor(cell / map.w) * s
  ctx.globalAlpha = alpha
  ctx.fillStyle = shades(palette)[Math.round(Math.max(0, Math.min(1, t)) * (SHADES - 1))]
  if (map.terrain[cell] === OPEN) ctx.fillRect(x, y, s, s)
  else {
    const size = s * 0.6
    ctx.beginPath()
    ctx.roundRect(x + (s - size) / 2, y + (s - size) / 2, size, size, size * 0.18)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

function stroke({ ctx }: Pen, points: Point[], colour: string, width: number, dash: number[] = []) {
  if (points.length < 2) return
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.setLineDash(dash)
  ctx.strokeStyle = colour
  ctx.lineWidth = width
  ctx.beginPath()
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.stroke()
  ctx.restore()
}

function route(pen: Pen, points: Point[]) {
  stroke(pen, points, pen.palette.casing, Math.max(5, pen.s * 0.46))
  stroke(pen, points, pen.palette.route, Math.max(3, pen.s * 0.26))
}

function dot({ ctx }: Pen, [x, y]: Point, r: number, fill: string, ring?: string) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
  if (!ring) return
  ctx.strokeStyle = ring
  ctx.lineWidth = Math.max(1.5, r * 0.25)
  ctx.stroke()
}

function drawDstar(pen: Pen, result: DstarResult, position: number) {
  const { ctx, map, palette, s } = pen
  const now = dstarAt(result, map.start, position)
  for (const cell of new Set(now.earlier)) if (map.terrain[cell] !== WALL) tint(pen, cell, 0.1, 0.28)
  now.recent.forEach((cell, i) => {
    if (map.terrain[cell] !== WALL) tint(pen, cell, i / Math.max(1, now.recent.length - 1))
  })
  if (now.changes && !(position >= result.length)) {
    // Point out what just changed.
    ctx.strokeStyle = palette.route
    ctx.lineWidth = Math.max(2, s * 0.12)
    for (const cell of result.changes[now.changes - 1].cells) {
      ctx.beginPath()
      ctx.roundRect((cell % map.w) * s, Math.floor(cell / map.w) * s, s, s, s * 0.3)
      ctx.stroke()
    }
  }
  if (now.route >= 0 && !now.planning) {
    const path = result.routes[now.route]
    route(pen, path.slice(Math.max(0, path.indexOf(now.walker))).map((c) => centre(pen, c)))
  }
  const trail = now.trail.map((c) => centre(pen, c))
  stroke(pen, trail, palette.casing, Math.max(3, s * 0.24))
  stroke(pen, trail, palette.pin, Math.max(1.5, s * 0.12), [Math.max(3, s * 0.22), Math.max(4, s * 0.26)])
  return now.moves ? now.walker : -1
}

function drawFlow(pen: Pen, result: FlowResult, position: number) {
  const { ctx, palette, s } = pen
  const reach = (result.farthest * Math.min(1, position / FLOW_FIELD_STEPS)) + 1e-6
  for (let cell = 0; cell < result.field.length; cell++) {
    const cost = result.field[cell]
    if (cost <= reach) tint(pen, cell, cost / Math.max(1, result.farthest), palette.inkAlpha * 0.75)
  }
  if (s >= 12) {
    ctx.strokeStyle = palette.pin
    ctx.globalAlpha = 0.55
    ctx.lineWidth = Math.max(1, s * 0.07)
    ctx.lineCap = 'round'
    ctx.beginPath()
    for (let cell = 0; cell < result.next.length; cell++) {
      if (result.next[cell] < 0 || result.field[cell] > reach) continue
      const [x, y] = centre(pen, cell)
      const [tx, ty] = centre(pen, result.next[cell])
      const angle = Math.atan2(ty - y, tx - x)
      const ux = Math.cos(angle) * s * 0.2
      const uy = Math.sin(angle) * s * 0.2
      ctx.moveTo(x - ux, y - uy)
      ctx.lineTo(x + ux, y + uy)
      for (const turn of [-2.5, 2.5]) {
        ctx.moveTo(x + ux, y + uy)
        ctx.lineTo(x + ux + Math.cos(angle + turn) * s * 0.15, y + uy + Math.sin(angle + turn) * s * 0.15)
      }
    }
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  const at = Math.max(0, (position - FLOW_FIELD_STEPS) / FLOW_TICK)
  const tick = Math.min(result.ticks - 1, Math.floor(at))
  const later = Math.min(result.ticks - 1, tick + 1)
  for (let i = 0; i < result.agents; i++) {
    const from = result.positions[tick * result.agents + i]
    if (from < 0) continue
    const to = result.positions[later * result.agents + i]
    const spot = between(centre(pen, from), centre(pen, to < 0 ? from : to), Math.min(1, at - tick))
    dot(pen, spot, Math.max(2.5, s * 0.27), palette.route, palette.casing)
  }
}

function drawCbs(pen: Pen, result: CbsResult, position: number) {
  const { ctx, palette, s } = pen
  if (!result.rounds.length) return
  const planning = result.rounds.length * CBS_ROUND
  const { paths, clash } = result.rounds[Math.min(result.rounds.length - 1, Math.floor(position / CBS_ROUND))]
  const moving = result.outcome === 'found' && position >= planning
  const turn = moving ? (position - planning) / CBS_MOVE : 0
  const r = Math.max(8, s * 0.42)
  const label = ([x, y]: Point, text: string, colour: string) => {
    ctx.fillStyle = colour
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `800 ${r * 1.2}px "Overpass Variable", sans-serif`
    ctx.fillText(text, x, y + r * 0.1)
  }
  paths.forEach((path, i) => {
    // Side by side, so shared stretches still show every colour.
    const shift = (i - (paths.length - 1) / 2) * Math.max(2, s * 0.13)
    const points = path.map((c): Point => {
      const [x, y] = centre(pen, c)
      return [x + shift, y + shift]
    })
    ctx.globalAlpha = moving ? 0.45 : 1
    stroke(pen, points, palette.team[i], Math.max(2, s * 0.13))
    ctx.globalAlpha = 1
  })
  result.agents.forEach(({ goal }, i) => {
    dot(pen, centre(pen, goal), r, palette.sheet, palette.team[i])
    label(centre(pen, goal), String(i + 1), palette.pin)
  })
  paths.forEach((path, i) => {
    const step = Math.min(path.length - 1, Math.floor(turn))
    const spot = between(centre(pen, path[step]), centre(pen, path[Math.min(path.length - 1, step + 1)]), Math.min(1, turn - Math.floor(turn)))
    dot(pen, spot, r, palette.team[i], palette.casing)
    label(spot, String(i + 1), palette.teamText)
  })
  if (clash && !moving) {
    const spot = centre(pen, clash.cell)
    ctx.beginPath()
    ctx.arc(spot[0], spot[1], r * 1.5, 0, Math.PI * 2)
    ctx.strokeStyle = palette.casing
    ctx.lineWidth = Math.max(5, s * 0.3)
    ctx.stroke()
    ctx.strokeStyle = palette.route
    ctx.lineWidth = Math.max(3, s * 0.16)
    ctx.stroke()
  }
}

function drawRrt(pen: Pen, result: RrtResult, position: number) {
  const { ctx, palette, s } = pen
  const events = Math.min(result.length, Math.floor(position))
  const parent = new Int32Array(result.x.length).fill(-2)
  for (let i = 0; i < events; i++) parent[result.node[i]] = result.parent[i]
  ctx.strokeStyle = palette.frontier[0]
  ctx.globalAlpha = 0.75
  ctx.lineWidth = Math.max(1, s * 0.06)
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i < parent.length; i++) {
    if (parent[i] < 0) continue
    ctx.moveTo(result.x[parent[i]] * s, result.y[parent[i]] * s)
    ctx.lineTo(result.x[i] * s, result.y[i] * s)
  }
  ctx.stroke()
  ctx.globalAlpha = 1
  const best = result.best.findLast((b) => b.at <= events)
  if (best) {
    const points: Point[] = []
    for (let i = 0; i < best.path.length; i += 2) points.push([best.path[i] * s, best.path[i + 1] * s])
    route(pen, points)
  }
  const newest = events < result.length ? result.node[events - 1] : -1
  if (newest > 0) dot(pen, [result.x[newest] * s, result.y[newest] * s], Math.max(2.5, s * 0.16), palette.route, palette.casing)
}

function drawLearning(pen: Pen, result: LearnResult, position: number) {
  const { map, palette, s } = pen
  if (!result.rounds) return
  const { done, snapshot, progress } = learnAt(result, position)
  const size = map.terrain.length
  if (snapshot >= 0) {
    for (let cell = 0; cell < size; cell++) {
      const value = result.snapshots[snapshot * size + cell]
      if (value >= 0) tint(pen, cell, value, 0.12 + value * (palette.inkAlpha - 0.12))
    }
  }
  if (done >= result.rounds) {
    route(pen, result.path.map((c) => centre(pen, c)))
    return
  }
  for (let walker = 0; walker < result.walkers; walker++) {
    const begin = result.offsets[done * result.walkers + walker]
    const steps = result.offsets[done * result.walkers + walker + 1] - begin
    const at = progress * (steps - 1)
    const here = Math.floor(at)
    const spot = between(
      centre(pen, result.trails[begin + here]),
      centre(pen, result.trails[begin + Math.min(steps - 1, here + 1)]),
      at - here,
    )
    if (result.walkers === 1) {
      const trail = [...result.trails.subarray(begin, begin + here + 1)].map((c) => centre(pen, c))
      stroke(pen, [...trail, spot], palette.casing, Math.max(3, s * 0.24))
      stroke(pen, [...trail, spot], palette.route, Math.max(1.5, s * 0.12))
    }
    dot(pen, spot, Math.max(2.5, s * (result.walkers === 1 ? 0.32 : 0.2)), palette.route, palette.casing)
  }
}

/** Draws a specialist mode and returns the cell of its lone traveller, or -1. */
export function drawLab(pen: Pen, result: LabResult, position: number): number {
  switch (result.kind) {
    case 'dstar':
      return drawDstar(pen, result, position)
    case 'flow':
      drawFlow(pen, result, position)
      break
    case 'cbs':
      drawCbs(pen, result, position)
      break
    case 'rrt':
      drawRrt(pen, result, position)
      break
    case 'learn':
      drawLearning(pen, result, position)
      break
  }
  return -1
}
