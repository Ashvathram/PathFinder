import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { movePin, paint, pinAt, TERRAIN, toggleWaypoint, type MapData, type PinRef } from '../core/map'
import type { RunResult } from '../engine/run'
import type { Playhead } from '../engine/trace'
import { MapRenderer } from '../render/MapRenderer'
import type { Theme } from '../render/palette'
import { CellFacts } from './CellFacts'
import { LabFacts, type LabScene } from './LabFacts'
import { TOOLS, type ToolId } from './tools'

export interface Lane {
  result: RunResult
  playhead: Playhead
}

interface Props {
  label: string
  map: MapData
  lane: Lane | null
  lab?: LabScene | null
  position: number
  reveal: number
  theme: Theme
  tool: ToolId
  canInspect: boolean
  /** Off where the page itself needs to scroll. */
  canZoom?: boolean
  /** Changing this puts the map back to its full view. */
  viewReset: number
  onStrokeStart(): void
  /** Applies an edit to the latest map; the edit returns false when it changes nothing. */
  onEdit(edit: (draft: MapData) => boolean): void
  onStrokeEnd(): void
  onHover(cell: number): void
}

type Gesture =
  | { kind: 'paint'; terrain: number; last: number }
  | { kind: 'pin'; pin: PinRef; from: number; moved: boolean }
  | { kind: 'pan'; x: number; y: number }
  | { kind: 'pinch'; distance: number; x: number; y: number }
  | { kind: 'inspect' }

/** Every cell on the line between two, so fast strokes leave no gaps. */
function cellsBetween(map: MapData, a: number, b: number): number[] {
  const ax = a % map.w
  const ay = Math.floor(a / map.w)
  const bx = b % map.w
  const by = Math.floor(b / map.w)
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay))
  return Array.from({ length: steps }, (_, i) => {
    const t = (i + 1) / steps
    return Math.round(ay + (by - ay) * t) * map.w + Math.round(ax + (bx - ax) * t)
  })
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

export function MapView(props: Props) {
  const { label, map, lane, lab = null, position, reveal, theme, tool, canInspect, canZoom = true, viewReset } = props
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<MapRenderer | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const shiftHeld = useRef(false)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [hover, setHover] = useState(-1)
  const [view, setView] = useState(0)
  const [spoken, setSpoken] = useState('')
  const carried = useRef<PinRef | null>(null)

  useLayoutEffect(() => {
    renderer.current = new MapRenderer(canvas.current!)
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      renderer.current!.resize(width, height, devicePixelRatio || 1)
      setSize({ width, height })
    })
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    renderer.current!.resetView()
    setView((v) => v + 1)
  }, [viewReset, map.w, map.h])

  useLayoutEffect(() => {
    if (!size.width) return
    renderer.current!.draw({
      map,
      theme,
      playhead: lane?.playhead ?? null,
      result: lane?.result ?? null,
      lab,
      reveal,
      hover,
      inspect: canInspect ? hover : -1,
    })
  }, [map, theme, lane, lab, position, reveal, hover, canInspect, size, view])

  const latest = useRef(props)
  useEffect(() => {
    latest.current = props
  })

  useEffect(() => {
    const element = canvas.current!
    // React attaches wheel listeners as passive, which can't stop the page from scrolling.
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const bounds = element.getBoundingClientRect()
      renderer.current!.zoomAt(
        latest.current.map,
        event.clientX - bounds.left,
        event.clientY - bounds.top,
        Math.exp(-event.deltaY * 0.0015),
      )
      setView((v) => v + 1)
    }
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Shift') shiftHeld.current = event.type === 'keydown'
    }
    if (canZoom) element.addEventListener('wheel', wheel, { passive: false })
    addEventListener('keydown', key)
    addEventListener('keyup', key)
    return () => {
      element.removeEventListener('wheel', wheel)
      removeEventListener('keydown', key)
      removeEventListener('keyup', key)
    }
  }, [canZoom])

  const point = (event: React.PointerEvent) => {
    const bounds = canvas.current!.getBoundingClientRect()
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }

  /** Pins are easier to grab than one cell, especially by finger. */
  const findPin = (x: number, y: number, cell: number, reach: number): { pin: PinRef; cell: number } | null => {
    const direct = cell >= 0 ? pinAt(map, cell) : null
    if (direct) return { pin: direct, cell }
    for (const at of [map.start, map.goal, ...map.waypoints]) {
      const centre = renderer.current!.centreOf(map, at)
      if (Math.hypot(centre.x - x, centre.y - y) <= reach) return { pin: pinAt(map, at)!, cell: at }
    }
    return null
  }

  const pointHover = (cell: number) => {
    if (cell === hover) return
    setHover(cell)
    props.onHover(cell)
  }

  const down = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = point(event)
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, { x, y })
    if (pointers.current.size === 2) {
      if (gesture.current?.kind === 'paint' || gesture.current?.kind === 'pin') props.onStrokeEnd()
      const [a, b] = [...pointers.current.values()]
      gesture.current = { kind: 'pinch', distance: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      return
    }
    if (pointers.current.size > 2) return
    if (event.button === 1 || shiftHeld.current) {
      event.preventDefault()
      gesture.current = { kind: 'pan', x, y }
      return
    }
    const cell = renderer.current!.cellAt(map, x, y)
    pointHover(cell)
    if (tool === 'inspect' && event.button === 0) {
      gesture.current = { kind: 'inspect' }
      return
    }
    const erase = event.button === 2 || tool === 'erase'
    const hit = findPin(x, y, cell, event.pointerType === 'touch' ? 20 : 11)
    if (hit && !(erase && hit.pin.kind === 'waypoint')) {
      props.onStrokeStart()
      gesture.current = { kind: 'pin', pin: hit.pin, from: hit.cell, moved: false }
      return
    }
    if (cell < 0) return
    props.onStrokeStart()
    if (hit || (tool === 'waypoint' && !erase)) {
      const at = hit?.cell ?? cell
      props.onEdit((draft) => toggleWaypoint(draft, at))
      props.onStrokeEnd()
      return
    }
    const terrain = erase ? 0 : TOOLS.find((t) => t.id === tool)!.terrain!
    gesture.current = { kind: 'paint', terrain, last: cell }
    props.onEdit((draft) => paint(draft, cell, terrain))
  }

  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = point(event)
    if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x, y })
    const active = gesture.current
    if (active?.kind === 'pinch') {
      const [a, b] = [...pointers.current.values()]
      if (!b) return
      const distance = Math.hypot(a.x - b.x, a.y - b.y)
      const centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      renderer.current!.zoomAt(map, centre.x, centre.y, distance / Math.max(1, active.distance))
      renderer.current!.panBy(map, centre.x - active.x, centre.y - active.y)
      gesture.current = { kind: 'pinch', distance, ...centre }
      setView((v) => v + 1)
      return
    }
    if (active?.kind === 'pan') {
      renderer.current!.panBy(map, x - active.x, y - active.y)
      gesture.current = { kind: 'pan', x, y }
      setView((v) => v + 1)
      return
    }
    const cell = renderer.current!.cellAt(map, x, y)
    pointHover(cell)
    if (cell < 0 || !active) return
    if (active.kind === 'paint' && cell !== active.last) {
      const cells = cellsBetween(map, active.last, cell)
      active.last = cell
      props.onEdit((draft) => cells.map((c) => paint(draft, c, active.terrain)).some(Boolean))
    } else if (active.kind === 'pin') {
      if (cell !== active.from) active.moved = true
      if (active.moved) props.onEdit((draft) => movePin(draft, active.pin, cell))
    }
  }

  const up = (event: React.PointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(event.pointerId)
    const active = gesture.current
    if (active?.kind === 'pinch') {
      if (!pointers.current.size) gesture.current = null
      return
    }
    gesture.current = null
    if (active?.kind === 'pin') {
      if (!active.moved && tool === 'waypoint' && active.pin.kind === 'waypoint') {
        props.onEdit((draft) => toggleWaypoint(draft, active.from))
      }
      props.onStrokeEnd()
    } else if (active?.kind === 'paint') props.onStrokeEnd()
    if (event.pointerType === 'touch' && tool !== 'inspect') pointHover(-1)
  }

  const say = (cell: number, extra = '') => {
    const pin = pinAt(map, cell)
    const what = pin ? (pin.kind === 'waypoint' ? `waypoint ${pin.index + 1}` : pin.kind) : TERRAIN[map.terrain[cell]].name
    setSpoken(`${extra}Column ${(cell % map.w) + 1}, row ${Math.floor(cell / map.w) + 1}, ${what}`)
  }

  const drop = () => {
    if (!carried.current) return
    carried.current = null
    props.onStrokeEnd()
  }

  /** Everything the mouse can do to a cell, from the keyboard. */
  const keyDown = (event: React.KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const cursor = hover >= 0 && hover < map.terrain.length ? hover : map.start
    const move = ARROWS[event.key]
    const terrain = tool === 'erase' ? 0 : TOOLS.find((t) => t.id === tool)?.terrain
    if (move) {
      const x = Math.max(0, Math.min(map.w - 1, (cursor % map.w) + move[0]))
      const y = Math.max(0, Math.min(map.h - 1, Math.floor(cursor / map.w) + move[1]))
      const cell = hover < 0 ? cursor : y * map.w + x
      const pin = carried.current
      if (pin) props.onEdit((draft) => movePin(draft, pin, cell))
      else if (event.shiftKey && terrain !== undefined) {
        props.onStrokeStart()
        props.onEdit((draft) => paint(draft, cell, terrain))
        props.onStrokeEnd()
      }
      pointHover(cell)
      say(cell)
    } else if (event.key === ' ' || event.key === 'Enter') {
      const pin = pinAt(map, cursor)
      pointHover(cursor)
      if (carried.current) {
        drop()
        say(cursor, 'Dropped. ')
      } else if (tool === 'waypoint' ? !pin || pin.kind === 'waypoint' : tool === 'erase' && pin?.kind === 'waypoint') {
        props.onStrokeStart()
        props.onEdit((draft) => toggleWaypoint(draft, cursor))
        props.onStrokeEnd()
        setSpoken(pin ? 'Waypoint removed' : 'Waypoint added')
      } else if (pin && tool !== 'inspect') {
        props.onStrokeStart()
        carried.current = pin
        setSpoken(`Picked up the ${pin.kind}. Move it with the arrow keys and press Space to drop it.`)
      } else if (terrain !== undefined) {
        props.onStrokeStart()
        props.onEdit((draft) => paint(draft, cursor, terrain))
        props.onStrokeEnd()
        setSpoken(`${TERRAIN[terrain].name} placed`)
      }
    } else if (event.key === 'Escape') {
      drop()
      canvas.current!.blur()
    } else return
    event.preventDefault()
    event.stopPropagation()
  }

  const showCard = canInspect && tool === 'inspect' && hover >= 0 && hover < map.terrain.length && (lane || lab)
  // The card opens towards the middle of the map, so it always stays on screen.
  const at = showCard ? renderer.current!.centreOf(map, hover) : null

  return (
    <div className="map-view" ref={box}>
      <canvas
        ref={canvas}
        role="application"
        tabIndex={0}
        aria-label={`${label} map, ${map.w} by ${map.h} cells, ${map.waypoints.length} waypoints. Arrow keys move, Space uses the ${tool} tool.`}
        onKeyDown={keyDown}
        onBlur={drop}
        // A click should leave Space and the arrows controlling playback.
        onMouseDown={(event) => event.preventDefault()}
        style={{ cursor: tool === 'inspect' ? 'help' : 'crosshair' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={(event) => event.pointerType !== 'touch' && !gesture.current && pointHover(-1)}
        onContextMenu={(event) => event.preventDefault()}
      />
      <p className="unseen" aria-live="polite">{spoken}</p>
      {at && (
        <div
          className="cell-card"
          style={{
            left: at.x > size.width / 2 ? undefined : at.x + at.cell,
            right: at.x > size.width / 2 ? size.width - at.x + at.cell : undefined,
            top: at.y > size.height / 2 ? undefined : at.y,
            bottom: at.y > size.height / 2 ? size.height - at.y : undefined,
          }}
        >
          {lab ? <LabFacts map={map} cell={hover} scene={lab} /> : lane && <CellFacts map={map} cell={hover} playhead={lane.playhead} />}
        </div>
      )}
    </div>
  )
}
