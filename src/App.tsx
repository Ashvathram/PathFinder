import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { generate, type GeneratorId } from './core/generate'
import { History } from './core/history'
import { cloneMap, createMap, isUniform, OPEN, WALL, type MapData } from './core/map'
import { randomSeed } from './core/rng'
import {
  DEFAULT_OPTIONS,
  loadSession,
  loadTheme,
  markTutorialSeen,
  saveSession,
  saveTheme,
  tutorialSeen,
} from './core/storage'
import { Solver } from './engine/client'
import { getAlgorithm, type AlgorithmId } from './engine/registry'
import type { Options, RunResult } from './engine/run'
import { Playhead } from './engine/trace'
import { AlgorithmPicker } from './ui/AlgorithmPicker'
import { ColourKey } from './ui/ColourKey'
import { Guide } from './ui/Guide'
import { Icon } from './ui/icons'
import { MapMenu, type MapSize } from './ui/MapMenu'
import { MapView, type Lane } from './ui/MapView'
import { Panel } from './ui/Panel'
import { Playback } from './ui/Playback'
import { Shortcuts } from './ui/Shortcuts'
import { ToolRail } from './ui/ToolRail'
import { TOOLS, type ToolId } from './ui/tools'
import { TOUR, tourMap, type TourState } from './ui/tour'

const CELL_SIZE: Record<MapSize, number> = { small: 40, medium: 27, large: 17 }

/** A blank map whose cells fill the space available. Odd sizes suit the maze generators. */
function mapFor(width: number, height: number, size: MapSize): MapData {
  const odd = (n: number, max: number) => {
    const count = Math.max(9, Math.min(max, Math.floor(n)))
    return count % 2 ? count : count - 1
  }
  const cell = CELL_SIZE[size]
  return createMap(odd(width / cell, 121), odd(height / cell, 81))
}

interface Tour {
  step: number
  done: boolean
  /** How things stood when the step began, to notice what has changed. */
  before: TourState
  /** What to put back at the end. */
  restore: { map: MapData; algorithms: [AlgorithmId, AlgorithmId]; race: boolean; options: Options; history: History<MapData> }
}

/** Space for the map, including the part the tutorial card borrows while it is open. */
function stageSize(stage: HTMLElement) {
  const { width, height } = stage.getBoundingClientRect()
  return { width, height: height + (document.querySelector<HTMLElement>('.guide')?.offsetHeight ?? 0) }
}

const routeSteps = (result: RunResult) =>
  result.path.length ? Math.max(24, Math.round(result.trace.length * 0.12)) : 0

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function App() {
  const [saved] = useState(loadSession)
  const [map, setMap] = useState<MapData | null>(saved?.map ?? null)
  const [algorithms, setAlgorithms] = useState<[AlgorithmId, AlgorithmId]>(saved?.algorithms ?? ['astar', 'dijkstra'])
  const [race, setRace] = useState(saved?.race ?? false)
  const [options, setOptions] = useState<Options>(saved?.options ?? DEFAULT_OPTIONS)
  const [speed, setSpeed] = useState(saved?.speed ?? 1)
  const [theme, setTheme] = useState(loadTheme)
  const [tool, setTool] = useState<ToolId>('ridge')
  const [size, setSize] = useState<MapSize>('medium')
  const [results, setResults] = useState<RunResult[]>([])
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [panel, setPanel] = useState(() => matchMedia('(min-width: 1000px)').matches)
  const [help, setHelp] = useState(false)
  const [inspect, setInspect] = useState<{ lane: number; cell: number } | null>(null)
  const [viewReset, setViewReset] = useState(0)
  const [runs, setRuns] = useState(0)
  const [tour, setTour] = useState<Tour | null>(null)
  const [offer, setOffer] = useState(() => !tutorialSeen())
  const [, setHistoryTick] = useState(0)

  const stage = useRef<HTMLDivElement>(null)
  const solver = useRef<Solver | null>(null)
  const history = useRef(new History<MapData>())
  const beforeStroke = useRef<MapData | null>(null)
  const mapRef = useRef(map)

  const active = useMemo(() => (race ? algorithms : algorithms.slice(0, 1)), [race, algorithms])
  const cells = map ? map.terrain.length : 0

  // One playhead per result; they are moved to the current position while rendering below.
  const playheads = useMemo(() => results.map((r) => new Playhead(r.trace, r.trace.length ? cells : 0)), [results, cells])
  const total = Math.max(0, ...results.map((r) => r.trace.length + routeSteps(r)))
  const finished = total > 0 && position >= total

  /** Solve in the background, then play from the start or jump straight to the outcome. */
  const run = useCallback((how: 'play' | 'show', next: { map: MapData; active: AlgorithmId[]; options: Options }) => {
    solver.current?.solve(next.map, next.active, next.options, (found) => {
      const end = Math.max(0, ...found.map((r) => r.trace.length + routeSteps(r)))
      const animate = how === 'play' && !reducedMotion()
      setResults(found)
      setPosition(animate ? 0 : end)
      setPlaying(animate && end > 0)
    })
  }, [])

  const commitMap = useCallback((next: MapData) => {
    mapRef.current = next
    setMap(next)
  }, [])

  const replaceMap = useCallback(
    (next: MapData, how: 'play' | 'show' = 'play') => {
      if (mapRef.current) history.current.push(mapRef.current)
      setHistoryTick((t) => t + 1)
      setResults([])
      setPlaying(false)
      commitMap(next)
      run(how, { map: next, active, options })
    },
    [active, options, run, commitMap],
  )

  useEffect(() => {
    solver.current = new Solver()
    return () => solver.current?.dispose()
  }, [])

  // The first visit opens on generated terrain with a search already under way.
  const opened = useRef(false)
  useEffect(() => {
    if (opened.current && results.length) return
    opened.current = true
    const { width, height } = stageSize(stage.current!)
    const first = mapRef.current ?? generate(mapFor(width, height, 'medium'), 'terrain', randomSeed())
    commitMap(first)
    run('play', { map: first, active, options })
    // Runs once on load; later changes go through the handlers below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    saveTheme(theme)
  }, [theme])

  useEffect(() => {
    // The tutorial's map is only borrowed; keep the person's own one saved.
    if (!map || tour) return
    const timer = setTimeout(() => saveSession({ map, algorithms, race, options, speed }), 300)
    return () => clearTimeout(timer)
  }, [map, algorithms, race, options, speed, tour])

  useEffect(() => {
    if (!playing) return
    // Longer searches play faster, so every run lasts a few seconds at normal speed.
    const seconds = Math.min(9, 2.5 + total / 900)
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const elapsed = Math.min(0.1, (now - last) / 1000)
      last = now
      setPosition((p) => Math.min(total, p + (total / seconds) * speed * elapsed))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, total, speed])

  if (playing && finished) setPlaying(false)

  const seek = useCallback((to: number) => {
    setPlaying(false)
    setPosition(Math.max(0, Math.min(total, to)))
  }, [total])

  const start = () => {
    if (!map) return
    setRuns((n) => n + 1)
    run('play', { map, active, options })
  }

  const togglePlay = () => {
    if (!total || finished) start()
    else setPlaying(!playing)
  }

  const change = (next: { algorithms?: [AlgorithmId, AlgorithmId]; race?: boolean; options?: Options }) => {
    const pair = next.algorithms ?? algorithms
    const both = next.race ?? race
    const rules = next.options ?? options
    if (next.algorithms) setAlgorithms(pair)
    if (next.race !== undefined) setRace(both)
    if (next.options) setOptions(rules)
    setResults([])
    setPlaying(false)
    // Sliders and switches show their effect at once; a new line-up is worth watching.
    if (map) run(next.options ? 'show' : 'play', { map, active: both ? pair : [pair[0]], options: rules })
  }

  const strokeStart = useCallback(() => {
    beforeStroke.current = mapRef.current
    setPlaying(false)
  }, [])

  const edit = useCallback(
    (apply: (draft: MapData) => boolean) => {
      const draft = cloneMap(mapRef.current!)
      if (!apply(draft)) return
      commitMap(draft)
      run('show', { map: draft, active, options })
    },
    [active, options, run, commitMap],
  )

  const strokeEnd = useCallback(() => {
    if (beforeStroke.current && beforeStroke.current !== mapRef.current) {
      history.current.push(beforeStroke.current)
      setHistoryTick((t) => t + 1)
    }
    beforeStroke.current = null
  }, [])

  const travel = (direction: 'undo' | 'redo') => {
    const next = map && history.current[direction](map)
    if (!next) return
    setHistoryTick((t) => t + 1)
    setPlaying(false)
    commitMap(next)
    run('show', { map: next, active, options })
  }

  const now: TourState | null = map && { map, race, finished, runs }
  if (tour && now && !tour.done && TOUR[tour.step].done?.(now, tour.before)) setTour({ ...tour, done: true })

  const goTo = (step: number) => tour && now && setTour({ ...tour, step, done: false, before: now })

  const load = (next: { map: MapData; algorithms: [AlgorithmId, AlgorithmId]; race: boolean; options: Options }) => {
    solver.current?.cancel()
    commitMap(next.map)
    setAlgorithms(next.algorithms)
    setRace(next.race)
    setOptions(next.options)
    setResults([])
    setPosition(0)
    setPlaying(false)
    setInspect(null)
  }

  const startTour = () => {
    if (!map) return
    const restore = tour?.restore ?? { map, algorithms, race, options, history: history.current }
    const lesson = tourMap(map)
    history.current = new History()
    load({ map: lesson, algorithms: ['astar', 'dijkstra'], race: false, options: DEFAULT_OPTIONS })
    setTool('ridge')
    setHelp(false)
    setOffer(false)
    markTutorialSeen()
    setTour({ step: 0, done: false, before: { map: lesson, race: false, finished: false, runs }, restore })
  }

  const closeGuide = () => {
    markTutorialSeen()
    setOffer(false)
    if (!tour) return
    const { restore } = tour
    history.current = restore.history
    load(restore)
    run('show', { map: restore.map, active: restore.race ? restore.algorithms : [restore.algorithms[0]], options: restore.options })
    setTour(null)
  }

  const target = tour && !tour.done ? TOUR[tour.step].target : undefined
  useEffect(() => {
    const control = target && document.querySelector<HTMLElement>(`[data-tour="${target}"]`)
    if (!control) return
    control.dataset.spot = ''
    control.scrollIntoView({ block: 'nearest', inline: 'center' })
    return () => {
      delete control.dataset.spot
    }
  }, [target])

  const blank = (cellSize: MapSize) => {
    const { width, height } = stageSize(stage.current!)
    return mapFor(width, height, cellSize)
  }

  const newMap = (id: GeneratorId, cellSize = size) => replaceMap(generate(blank(cellSize), id, randomSeed()))

  const flatten = () => {
    if (!map) return
    const next = cloneMap(map)
    next.terrain = next.terrain.map((t) => (t === WALL ? WALL : OPEN))
    replaceMap(next)
  }

  const keyHandler = useRef<(event: KeyboardEvent) => void>(() => {})
  useEffect(() => {
    keyHandler.current = (event) => {
      const target = event.target as HTMLElement
      if (help || target.closest('.popover-body')) return
      const key = event.key.toLowerCase()
      if (event.ctrlKey || event.metaKey) {
        if (key === 'z') travel(event.shiftKey ? 'redo' : 'undo')
        else if (key === 'y') travel('redo')
        else return
        event.preventDefault()
        return
      }
      if (event.altKey) return
      const onControl = target.closest('button, input[type=checkbox]')
      const step = event.shiftKey ? 25 : 1
      if (key === ' ' && !onControl) togglePlay()
      else if (key === 'enter' && !onControl) start()
      else if (key === 'arrowleft' && target.tagName !== 'INPUT') seek(Math.floor(position) - step)
      else if (key === 'arrowright' && target.tagName !== 'INPUT') seek(Math.floor(position) + step)
      else if (key === 'g') newMap('terrain')
      else if (key === 'v') change({ race: !race })
      else if (key === 't') setTheme(theme === 'dark' ? 'light' : 'dark')
      else if (key === '0') setViewReset((n) => n + 1)
      else if (key === '?') setHelp(true)
      else if (TOOLS[+key - 1]) setTool(TOOLS[+key - 1].id)
      else return
      event.preventDefault()
    }
  })

  useEffect(() => {
    const key = (event: KeyboardEvent) => keyHandler.current(event)
    // After a mouse click, hand the keyboard back so Space controls playback, not the button.
    const click = (event: MouseEvent) => {
      const focused = document.activeElement
      if (event.detail > 0 && focused instanceof HTMLButtonElement) focused.blur()
    }
    addEventListener('keydown', key)
    addEventListener('click', click)
    return () => {
      removeEventListener('keydown', key)
      removeEventListener('click', click)
    }
  }, [])

  const conditions = useMemo(
    () => ({ uniform: !map || isUniform(map), diagonal: options.diagonal, weight: options.weight }),
    [map, options.diagonal, options.weight],
  )

  playheads.forEach((head) => head.seek(position))
  const lanes: (Lane | null)[] = active.map((id, i) =>
    results[i]?.algorithm === id ? { result: results[i], playhead: playheads[i] } : null,
  )

  const unsupported = active.filter((id) => getAlgorithm(id).needsUniform && !conditions.uniform)

  return (
    <div className={`app ${panel ? 'with-panel' : ''}`}>
      <header>
        <h1>PathFinder</h1>
        <div className="lineup">
          <AlgorithmPicker label="Algorithm" value={algorithms[0]} conditions={conditions} onChange={(id) => change({ algorithms: [id, algorithms[1]] })} />
          {race && (
            <>
              <span className="versus">vs</span>
              <AlgorithmPicker label="Second algorithm" value={algorithms[1]} conditions={conditions} onChange={(id) => change({ algorithms: [algorithms[0], id] })} />
            </>
          )}
          <button type="button" className="btn" data-tour="race" aria-pressed={race} title="Race two algorithms (V)" onClick={() => change({ race: !race })}>
            Race
          </button>
        </div>
        <button type="button" className="btn primary" data-tour="run" onClick={start}>
          <Icon name="play" size={18} />
          Run
        </button>
        <div className="actions">
          <MapMenu
            size={size}
            onSize={(s) => {
              setSize(s)
              newMap('terrain', s)
            }}
            onGenerate={(id) => newMap(id)}
            onClear={() => replaceMap(blank(size))}
            onFlatten={flatten}
          />
          <button type="button" className="icon-btn" aria-label="Undo" title="Undo (Ctrl Z)" disabled={!history.current.canUndo} onClick={() => travel('undo')}>
            <Icon name="undo" />
          </button>
          <button type="button" className="icon-btn" aria-label="Redo" title="Redo (Ctrl Shift Z)" disabled={!history.current.canRedo} onClick={() => travel('redo')}>
            <Icon name="redo" />
          </button>
          <button type="button" className="icon-btn" aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'} title="Light or dark (T)" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <button type="button" className="icon-btn" aria-label="Help and tutorial" title="Help and tutorial (?)" onClick={() => setHelp(true)}>
            <Icon name="help" />
          </button>
          <button type="button" className="icon-btn" aria-label="Details" title="Details" aria-pressed={panel} onClick={() => setPanel(!panel)}>
            <Icon name="panel" />
          </button>
        </div>
      </header>

      <ToolRail tool={tool} onTool={setTool} />

      <main ref={stage} className={race ? `race ${map && map.w > map.h ? 'wide' : ''}` : ''}>
        {map &&
          active.map((id, i) => {
            const lane = lanes[i]
            const steps = lane ? routeSteps(lane.result) : 0
            return (
              <div className="lane" key={i}>
                {race && <p className="lane-name">{getAlgorithm(id).name}</p>}
                <MapView
                  label={getAlgorithm(id).name}
                  map={map}
                  lane={lane}
                  position={position}
                  reveal={lane && steps ? Math.max(0, Math.min(1, (position - lane.result.trace.length) / steps)) : 0}
                  theme={theme}
                  tool={tool}
                  canInspect={!playing && !!lane}
                  viewReset={viewReset}
                  onStrokeStart={strokeStart}
                  onEdit={edit}
                  onStrokeEnd={strokeEnd}
                  onHover={(cell) => setInspect(cell < 0 ? null : { lane: i, cell })}
                />
              </div>
            )
          })}
        {unsupported.length > 0 && (
          <div className="notice" role="status">
            <p>{unsupported.map((id) => getAlgorithm(id).name).join(' and ')} only works when all open ground costs the same.</p>
            <button type="button" className="btn primary" onClick={flatten}>
              Flatten terrain
            </button>
          </div>
        )}
      </main>

      <div className="below">
        {(tour || offer) && (
          <Guide
            step={tour?.step ?? null}
            done={tour?.done ?? false}
            onStart={startTour}
            onNext={() => goTo(tour!.step + 1)}
            onBack={() => goTo(tour!.step - 1)}
            onClose={closeGuide}
          />
        )}
        <ColourKey theme={theme} algorithms={active} tool={tool} />
      </div>

      {panel && (
        <aside aria-label="Details">
          <button type="button" className="icon-btn sheet-close" aria-label="Close details" onClick={() => setPanel(false)}>
            <Icon name="close" />
          </button>
          {map && (
            <Panel
              algorithms={active}
              lanes={lanes}
              conditions={conditions}
              options={options}
              onOptions={(next) => change({ options: { ...options, ...next } })}
              map={map}
              finished={finished}
              inspect={playing ? null : inspect}
            />
          )}
        </aside>
      )}

      <Playback
        position={position}
        total={total}
        playing={playing}
        speed={speed}
        onPlay={togglePlay}
        onSeek={seek}
        onStep={(by) => seek(Math.floor(position) + by)}
        onSpeed={setSpeed}
      />
      {help && <Shortcuts onClose={() => setHelp(false)} onTutorial={startTour} />}
    </div>
  )
}
