import { GRASS, OPEN, SAND, SWAMP, WALL, WATER, type MapData } from '../core/map'
import type { RunResult } from '../engine/run'
import type { LabResult } from '../labs/types'
import { EXPLORED, FRONTIER, SCANNED, type Playhead } from '../engine/trace'
import { drawLab } from './drawLab'
import { PALETTES, ramp, type Palette, type Theme } from './palette'

export interface Scene {
  map: MapData
  theme: Theme
  playhead: Playhead | null
  result: RunResult | null
  /** A specialist mode, drawn in place of a search. */
  lab: { result: LabResult; position: number } | null
  /** Hand-drawn routes, in place of a search. */
  drawn?: { mine: number[]; best?: number[] }
  /** How much of the route is drawn, from 0 to 1. */
  reveal: number
  hover: number
  inspect: number
}

const INK_SHADES = 32

export class MapRenderer {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly ground = document.createElement('canvas')
  private groundKey = ''
  private groundMap: MapData | null = null
  private width = 0
  private height = 0
  private ratio = 1
  private zoom = 1
  private panX = 0
  private panY = 0
  private shades: Partial<Record<Theme, string[][]>> = {}

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
  }

  resize(width: number, height: number, ratio: number) {
    this.width = width
    this.height = height
    this.ratio = ratio
    this.canvas.width = Math.round(width * ratio)
    this.canvas.height = Math.round(height * ratio)
  }

  get zoomed() {
    return this.zoom > 1
  }

  resetView() {
    this.zoom = 1
    this.panX = 0
    this.panY = 0
  }

  /** Zoom while keeping the point under the cursor still. */
  zoomAt(map: MapData, x: number, y: number, factor: number) {
    const before = this.view(map)
    this.zoom = Math.max(1, Math.min(8, this.zoom * factor))
    const after = this.view(map)
    this.panX += x - after.x - ((x - before.x) / before.cell) * after.cell
    this.panY += y - after.y - ((y - before.y) / before.cell) * after.cell
    this.clampPan(map)
  }

  panBy(map: MapData, dx: number, dy: number) {
    this.panX += dx
    this.panY += dy
    this.clampPan(map)
  }

  private clampPan(map: MapData) {
    const { cell } = this.view(map)
    const spareX = Math.max(0, (map.w * cell - this.width) / 2)
    const spareY = Math.max(0, (map.h * cell - this.height) / 2)
    this.panX = Math.max(-spareX, Math.min(spareX, this.panX))
    this.panY = Math.max(-spareY, Math.min(spareY, this.panY))
  }

  private view(map: MapData) {
    const cell = Math.min(this.width / map.w, this.height / map.h) * this.zoom
    return {
      cell,
      x: (this.width - cell * map.w) / 2 + this.panX,
      y: (this.height - cell * map.h) / 2 + this.panY,
    }
  }

  /** Cell under a point, or -1 when outside the map. */
  cellAt(map: MapData, px: number, py: number): number {
    const { cell, x, y } = this.view(map)
    const cx = Math.floor((px - x) / cell)
    const cy = Math.floor((py - y) / cell)
    return cx >= 0 && cy >= 0 && cx < map.w && cy < map.h ? cy * map.w + cx : -1
  }

  /** Centre of a cell in canvas coordinates. */
  centreOf(map: MapData, at: number): { x: number; y: number; cell: number } {
    const { cell, x, y } = this.view(map)
    return { x: x + ((at % map.w) + 0.5) * cell, y: y + (Math.floor(at / map.w) + 0.5) * cell, cell }
  }

  draw(scene: Scene) {
    const { map, theme } = scene
    const { ctx, ratio } = this
    const palette = PALETTES[theme]
    const view = this.view(map)
    const key = [theme, view.cell, view.x, view.y, this.width, this.height, ratio].join()
    // Maps are never changed in place, so a new object means new ground.
    if (key !== this.groundKey || map !== this.groundMap) {
      this.drawGround(map, palette, view)
      this.groundKey = key
      this.groundMap = map
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.drawImage(this.ground, 0, 0)
    ctx.setTransform(ratio, 0, 0, ratio, view.x * ratio, view.y * ratio)
    if (scene.playhead) this.drawSearch(map, palette, theme, scene.playhead, view.cell)
    if (scene.result && scene.reveal > 0) this.drawRoute(map, palette, scene.result.path, scene.reveal, view.cell)
    if (scene.inspect >= 0 && scene.playhead) this.drawTrail(map, palette, scene.playhead, scene.inspect, view.cell)
    if (scene.drawn) {
      this.drawRoute(map, palette, scene.drawn.mine, 1, view.cell)
      if (scene.drawn.best) this.drawDashes(map, palette, scene.drawn.best, view.cell)
    }
    const team = scene.lab?.result.kind === 'cbs' && scene.lab.result.rounds.length > 0
    // A team brings its own numbered pins, drawn on top of everything else.
    if (scene.lab && !team) {
      const pen = { ctx, map, palette, s: view.cell }
      const walker = drawLab(pen, scene.lab.result, scene.lab.position)
      this.drawPins(map, palette, map.waypoints, view.cell)
      if (walker >= 0) this.drawWalker(map, palette, walker, view.cell)
    } else if (scene.lab) drawLab({ ctx, map, palette, s: view.cell }, scene.lab.result, scene.lab.position)
    else this.drawPins(map, palette, scene.result?.order ?? map.waypoints, view.cell)
    if (scene.hover >= 0) this.drawHover(map, palette, scene.hover, view.cell)
  }

  private drawGround(map: MapData, palette: Palette, view: { cell: number; x: number; y: number }) {
    const { ground, ratio } = this
    ground.width = this.canvas.width
    ground.height = this.canvas.height
    const ctx = ground.getContext('2d')!
    ctx.setTransform(ratio, 0, 0, ratio, view.x * ratio, view.y * ratio)
    const { w, h, terrain } = map
    const s = view.cell

    ctx.fillStyle = palette.sheet
    ctx.fillRect(0, 0, w * s, h * s)
    // Survey crosses at the corners keep cells countable without boxing them in.
    ctx.strokeStyle = palette.grid
    ctx.lineWidth = 1
    ctx.beginPath()
    const arm = Math.min(2.5, s / 7)
    for (let y = 1; y < h; y++) {
      for (let x = 1; x < w; x++) {
        ctx.moveTo(x * s - arm, y * s)
        ctx.lineTo(x * s + arm, y * s)
        ctx.moveTo(x * s, y * s - arm)
        ctx.lineTo(x * s, y * s + arm)
      }
    }
    ctx.stroke()

    const is = (kind: number, x: number, y: number) =>
      x >= 0 && y >= 0 && x < w && y < h && terrain[y * w + x] === kind
    /** One path of merged cells, with outer corners rounded. */
    const region = (kind: number, test: (x: number, y: number) => boolean, inset = 0) => {
      ctx.beginPath()
      const r = s * 0.42
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (!test(x, y)) continue
          const n = is(kind, x, y - 1)
          const e = is(kind, x + 1, y)
          const so = is(kind, x, y + 1)
          const we = is(kind, x - 1, y)
          const corners = [!n && !we ? r : 0, !n && !e ? r : 0, !so && !e ? r : 0, !so && !we ? r : 0]
          // A hair of overlap hides seams between neighbouring cells.
          ctx.roundRect(x * s + inset, y * s + inset, s + 0.4 - 2 * inset, s + 0.4 - 2 * inset, corners)
        }
      }
    }

    for (const kind of [GRASS, SAND, SWAMP, WATER]) {
      region(kind, (x, y) => is(kind, x, y))
      ctx.fillStyle = palette.ground[kind]
      ctx.fill()
    }
    if (s >= 11) this.drawMarks(ctx, map, palette, s)

    // Ridges rise in tiers: the further a cell is from open ground, the higher it stands.
    const height = ridgeHeights(map)
    const lift = Math.max(1, s * 0.12)
    ctx.save()
    ctx.translate(lift, lift * 1.3)
    region(WALL, (x, y) => is(WALL, x, y))
    ctx.fillStyle = palette.shadow
    ctx.fill()
    ctx.restore()
    region(WALL, (x, y) => is(WALL, x, y))
    ctx.fillStyle = palette.ridge[0]
    ctx.fill()
    for (const tier of [2, 3]) {
      ctx.fillStyle = palette.ridge[tier - 1]
      ctx.beginPath()
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (height[y * w + x] < tier) continue
          const up = (cx: number, cy: number) => cx < 0 || cy < 0 || cx >= w || cy >= h || height[cy * w + cx] >= tier
          const r = s * 0.42
          ctx.roundRect(x * s, y * s, s + 0.4, s + 0.4, [
            !up(x, y - 1) && !up(x - 1, y) ? r : 0,
            !up(x, y - 1) && !up(x + 1, y) ? r : 0,
            !up(x, y + 1) && !up(x + 1, y) ? r : 0,
            !up(x, y + 1) && !up(x - 1, y) ? r : 0,
          ])
        }
      }
      ctx.fill()
    }
    // Light falls from the north-west.
    const edge = (colour: string, north: boolean) => {
      ctx.strokeStyle = colour
      ctx.lineWidth = Math.max(1, s * 0.09)
      ctx.lineCap = 'round'
      ctx.beginPath()
      const o = ctx.lineWidth / 2
      const r = s * 0.3
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (!is(WALL, x, y)) continue
          const we = is(WALL, x - 1, y)
          const e = is(WALL, x + 1, y)
          const n = is(WALL, x, y - 1)
          const so = is(WALL, x, y + 1)
          if (north) {
            if (!n) {
              ctx.moveTo(x * s + (we ? 0 : r), y * s + o)
              ctx.lineTo((x + 1) * s - (e ? 0 : r), y * s + o)
            }
            if (!we) {
              ctx.moveTo(x * s + o, y * s + (n ? 0 : r))
              ctx.lineTo(x * s + o, (y + 1) * s - (so ? 0 : r))
            }
          } else {
            if (!so) {
              ctx.moveTo(x * s + (we ? 0 : r), (y + 1) * s - o)
              ctx.lineTo((x + 1) * s - (e ? 0 : r), (y + 1) * s - o)
            }
            if (!e) {
              ctx.moveTo((x + 1) * s - o, y * s + (n ? 0 : r))
              ctx.lineTo((x + 1) * s - o, (y + 1) * s - (so ? 0 : r))
            }
          }
        }
      }
      ctx.stroke()
    }
    edge(palette.ridgeShade, false)
    edge(palette.ridgeLight, true)
  }

  /** Small map symbols, so terrain reads without relying on colour. */
  private drawMarks(ctx: CanvasRenderingContext2D, map: MapData, palette: Palette, s: number) {
    ctx.lineWidth = Math.max(1, s * 0.06)
    ctx.lineCap = 'round'
    for (const kind of [GRASS, SAND, SWAMP, WATER]) {
      ctx.strokeStyle = palette.marks[kind]
      ctx.fillStyle = palette.marks[kind]
      ctx.beginPath()
      for (let i = 0; i < map.terrain.length; i++) {
        if (map.terrain[i] !== kind) continue
        const gx = i % map.w
        const gy = Math.floor(i / map.w)
        const roll = (Math.imul(i + 1, 2654435761) >>> 0) / 4294967296
        const x = (gx + 0.3 + roll * 0.3) * s
        const y = (gy + 0.55) * s
        if (kind === GRASS && roll < 0.75) {
          for (const lean of [-0.13, 0, 0.13]) {
            ctx.moveTo(x + lean * s * 0.4, y + 0.12 * s)
            ctx.lineTo(x + lean * s, y - (lean ? 0.06 : 0.14) * s)
          }
        } else if (kind === SAND) {
          for (const [dx, dy] of [[0, 0], [0.26, -0.22], [-0.12, 0.24]]) {
            const r = Math.max(0.6, s * 0.035)
            ctx.moveTo(x + dx * s + r, y + dy * s)
            ctx.arc(x + dx * s, y + dy * s, r, 0, Math.PI * 2)
          }
        } else if (kind === SWAMP) {
          ctx.moveTo((gx + 0.18) * s, y + 0.14 * s)
          ctx.lineTo((gx + 0.82) * s, y + 0.14 * s)
          for (const lean of [-0.16, 0, 0.16]) {
            ctx.moveTo((gx + 0.5 + lean * 0.5) * s, y + 0.06 * s)
            ctx.lineTo((gx + 0.5 + lean) * s, y - (lean ? 0.14 : 0.24) * s)
          }
        } else if (kind === WATER && (gx + gy) % 2 === 0) {
          ctx.moveTo((gx + 0.12) * s, y)
          ctx.quadraticCurveTo((gx + 0.31) * s, y - 0.18 * s, (gx + 0.5) * s, y)
          ctx.quadraticCurveTo((gx + 0.69) * s, y + 0.18 * s, (gx + 0.88) * s, y)
        }
      }
      if (kind === SAND) ctx.fill()
      else ctx.stroke()
    }
  }

  private inkShades(theme: Theme): string[][] {
    return (this.shades[theme] ??= PALETTES[theme].ink.map((stops) =>
      Array.from({ length: INK_SHADES }, (_, i) => {
        const [r, g, b] = ramp(stops, i / (INK_SHADES - 1))
        return `rgba(${r}, ${g}, ${b}, ${PALETTES[theme].inkAlpha})`
      }),
    ))
  }

  private drawSearch(map: MapData, palette: Palette, theme: Theme, head: Playhead, s: number) {
    const { ctx } = this
    const shades = this.inkShades(theme)
    // Cells bloom outwards over the last few expansions.
    const bloom = Math.max(6, head.expanded * 0.025)
    const total = Math.max(1, head.expanded)
    const settled = head.position >= head.trace.length
    for (let i = 0; i < head.status.length; i++) {
      const status = head.status[i]
      const ghost = head.ghost[i]
      if (!status && !ghost) continue
      const x = (i % map.w) * s
      const y = Math.floor(i / map.w) * s
      if (ghost && status !== EXPLORED && map.terrain[i] === OPEN) {
        ctx.fillStyle = palette.ghost
        ctx.fillRect(x, y, s + 0.3, s + 0.3)
      }
      if (status === EXPLORED) {
        const age = total - head.order[i]
        // On terrain the ink shrinks to a square, so the ground and its cost stay visible around it.
        const full = map.terrain[i] === OPEN ? 1 : 0.6
        const grow = full * (settled ? 1 : Math.min(1, 0.45 + (age / bloom) * 0.55))
        const size = s * grow
        const inset = (s - size) / 2
        ctx.fillStyle = shades[head.side[i]][Math.floor((head.order[i] / total) * (INK_SHADES - 1))]
        if (grow === 1) ctx.fillRect(x, y, s, s)
        else {
          ctx.beginPath()
          ctx.roundRect(x + inset, y + inset, size, size, size * 0.18)
          ctx.fill()
        }
      } else if (status === FRONTIER) {
        const size = s * 0.42
        ctx.fillStyle = palette.frontier[head.side[i]]
        ctx.beginPath()
        ctx.arc(x + s / 2, y + s / 2, size / 2, 0, Math.PI * 2)
        ctx.fill()
      } else if (status === SCANNED) {
        ctx.fillStyle = palette.scan
        ctx.fillRect(x, y, s, s)
      }
    }
    if (!settled && head.current >= 0) {
      ctx.strokeStyle = palette.current
      ctx.lineWidth = Math.max(1.5, s * 0.1)
      ctx.beginPath()
      ctx.roundRect((head.current % map.w) * s, Math.floor(head.current / map.w) * s, s, s, s * 0.25)
      ctx.stroke()
    }
  }

  private line(map: MapData, path: number[], s: number) {
    const { ctx } = this
    ctx.beginPath()
    path.forEach((cell, i) => {
      const x = ((cell % map.w) + 0.5) * s
      const y = (Math.floor(cell / map.w) + 0.5) * s
      if (i) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
    })
  }

  private drawRoute(map: MapData, palette: Palette, path: number[], reveal: number, s: number) {
    if (path.length < 2) return
    const { ctx } = this
    let length = 0
    for (let i = 1; i < path.length; i++) {
      const dx = (path[i] % map.w) - (path[i - 1] % map.w)
      const dy = Math.floor(path[i] / map.w) - Math.floor(path[i - 1] / map.w)
      length += Math.hypot(dx, dy) * s
    }
    ctx.save()
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    if (reveal < 1) ctx.setLineDash([length * reveal, length + s])
    this.line(map, path, s)
    ctx.strokeStyle = palette.casing
    ctx.lineWidth = Math.max(5, s * 0.46)
    ctx.stroke()
    ctx.strokeStyle = palette.route
    ctx.lineWidth = Math.max(3, s * 0.26)
    ctx.stroke()
    ctx.restore()
  }

  /** The way the search reached the inspected cell. */
  private drawTrail(map: MapData, palette: Palette, head: Playhead, cell: number, s: number) {
    if (!head.status[cell] || head.status[cell] === SCANNED) return
    const trail = [cell]
    while (head.parent[trail[trail.length - 1]] >= 0 && trail.length < head.parent.length) {
      trail.push(head.parent[trail[trail.length - 1]])
    }
    this.drawDashes(map, palette, trail, s)
  }

  private drawDashes(map: MapData, palette: Palette, trail: number[], s: number) {
    const { ctx } = this
    ctx.save()
    ctx.lineJoin = 'round'
    this.line(map, trail, s)
    ctx.strokeStyle = palette.casing
    ctx.lineWidth = Math.max(3, s * 0.2)
    ctx.stroke()
    ctx.setLineDash([Math.max(3, s * 0.22), Math.max(3, s * 0.2)])
    ctx.strokeStyle = palette.pin
    ctx.lineWidth = Math.max(1.5, s * 0.1)
    ctx.stroke()
    ctx.restore()
  }

  private drawPins(map: MapData, palette: Palette, order: number[], s: number) {
    const { ctx } = this
    const r = Math.max(9, s * 0.52)
    const at = (cell: number) => [((cell % map.w) + 0.5) * s, (Math.floor(cell / map.w) + 0.5) * s]
    const disc = (cell: number, fill: string, ring: string) => {
      const [x, y] = at(cell)
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = fill
      ctx.fill()
      ctx.strokeStyle = ring
      ctx.lineWidth = Math.max(2, r * 0.18)
      ctx.stroke()
      return [x, y]
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    order.forEach((cell, i) => {
      const [x, y] = disc(cell, palette.waypoint, palette.waypointText)
      ctx.fillStyle = palette.waypointText
      ctx.font = `700 ${r * 1.15}px "Overpass Variable", sans-serif`
      ctx.fillText(String(i + 1), x, y + r * 0.1)
    })
    {
      const [x, y] = disc(map.start, palette.pin, palette.casing)
      ctx.fillStyle = palette.pinText
      ctx.beginPath()
      ctx.moveTo(x - r * 0.3, y - r * 0.45)
      ctx.lineTo(x + r * 0.5, y)
      ctx.lineTo(x - r * 0.3, y + r * 0.45)
      ctx.fill()
    }
    {
      const [x, y] = disc(map.goal, palette.goal, palette.casing)
      ctx.strokeStyle = palette.goalText
      ctx.lineWidth = r * 0.2
      ctx.beginPath()
      ctx.arc(x, y, r * 0.45, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = palette.goalText
      ctx.beginPath()
      ctx.arc(x, y, r * 0.14, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  private drawWalker(map: MapData, palette: Palette, cell: number, s: number) {
    const { ctx } = this
    ctx.beginPath()
    ctx.arc(((cell % map.w) + 0.5) * s, (Math.floor(cell / map.w) + 0.5) * s, Math.max(6, s * 0.36), 0, Math.PI * 2)
    ctx.fillStyle = palette.pin
    ctx.fill()
    ctx.strokeStyle = palette.route
    ctx.lineWidth = Math.max(2.5, s * 0.14)
    ctx.stroke()
  }

  private drawHover(map: MapData, palette: Palette, cell: number, s: number) {
    const { ctx } = this
    ctx.strokeStyle = palette.pin
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.roundRect((cell % map.w) * s, Math.floor(cell / map.w) * s, s, s, s * 0.2)
    ctx.stroke()
  }
}

/** Distance of each ridge cell from open ground, up to 3. Map edges count as more ridge. */
function ridgeHeights(map: MapData): Uint8Array {
  const { w, h, terrain } = map
  const height = Uint8Array.from(terrain, (t) => (t === WALL ? 1 : OPEN))
  for (const tier of [2, 3]) {
    const before = height.slice()
    for (let i = 0; i < height.length; i++) {
      if (before[i] < tier - 1) continue
      const x = i % w
      const y = Math.floor(i / w)
      let inside = true
      for (let dy = -1; dy <= 1 && inside; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
          if (before[ny * w + nx] < tier - 1) inside = false
        }
      }
      if (inside) height[i] = tier
    }
  }
  return height
}
