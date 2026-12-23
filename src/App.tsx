import type { LoggedRun } from './account/api'
import { useAccount } from './account/useAccount'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { generate, type GeneratorId } from './core/generate'
import { History } from './core/history'
import { cloneMap, createMap, isUniform, OPEN, WALL, type MapData } from './core/map'
import { randomSeed } from './core/rng'
import {
  DEFAULT_OPTIONS,
  loadSession,
  markTutorialSeen,
  saveSession,
  tutorialSeen,
  type Session,
} from './core/storage'
import { Solver } from './engine/client'
import { playSeconds, revealAt, totalSteps } from './engine/playback'
import { getAlgorithm, type AlgorithmId } from './engine/registry'
import type { Options, RunResult } from './engine/run'
import { getLab } from './labs/catalogue'
import { afterDrawnChange, describe, momentOf, restingPoint } from './labs/describe'
import { dstarAt, mapAfter } from './labs/dstar'
import { DEFAULT_LAB_OPTIONS, type Change, type LabId, type LabOptions, type LabResult } from './labs/types'
import { Playhead } from './engine/trace'
import { codeInHash, decodeSession, encodeSession } from './share/code'
import { AlgorithmPicker } from './ui/AlgorithmPicker'
import { ColourKey } from './ui/ColourKey'
import { DailyMap } from './ui/DailyMap'
import { formatCost } from './ui/format'
import { Guide } from './ui/Guide'
import { Icon } from './ui/icons'
import type { LabScene } from './ui/LabFacts'
import { LabPanel } from './ui/LabPanel'
import { Library } from './ui/Library'
import { MainMenu } from './ui/MainMenu'
import { MapMenu, type MapSize } from './ui/MapMenu'
import { MapView, type Lane } from './ui/MapView'
import { Panel } from './ui/Panel'
import { Playback } from './ui/Playback'
import { ShareMenu } from './ui/ShareMenu'
import { Shortcuts } from './ui/Shortcuts'
import { ToolRail } from './ui/ToolRail'
import { TOOLS, type ToolId } from './ui/tools'
import { TOUR, tourMap, type TourState } from './ui/tour'
import { reducedMotion } from './ui/useSearch'
import { useTheme } from './ui/useTheme'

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

/** Everything a run depends on. */
interface Setup {
  map: MapData
  active: AlgorithmId[]
  options: Options
  lab: LabId | null
  labOptions: LabOptions
}

/** Drawing in the way of a D* Lite journey, which becomes part of the journey and not of the map. */
interface Interruption {
  at: number
  walker: number
  /** Earlier changes that still stand. */
  keep: Change[]
  drawn: Map<number, number>
  map: MapData
  resume: boolean
}

interface Tour {
  step: number
  done: boolean
  /** How things stood when the step began, to notice what has changed. */
  before: TourState
  /** What to put back at the end. */
  restore: { map: MapData; algorithms: [AlgorithmId, AlgorithmId]; race: boolean; options: Options; lab: LabId | null; history: History<MapData> }
}

/** Space for the map, including the part the tutorial card borrows while it is open. */
function stageSize(stage: HTMLElement) {
  const { width, height } = stage.getBoundingClientRect()
  return { width, height: height + (document.querySelector<HTMLElement>('.guide')?.offsetHeight ?? 0) }
}

/** One line about how a run went, for the history list. */
function summarise(map: MapData, results: RunResult[], lab: { id: LabId; result: LabResult } | null): Pick<LoggedRun, 'title' | 'detail'> {
  if (lab) return { title: getLab(lab.id).name, detail: describe(lab.id, lab.result, map, lab.result.length).say.slice(0, 120) }
  const each = results.map((r) => (r.outcome === 'found' ? `cost ${formatCost(r.cost)}, ${r.expanded.toLocaleString('en')} explored` : 'no route'))
  const detail = each.join(' vs ')
  return { title: results.map((r) => getAlgorithm(r.algorithm).name).join(' vs '), detail: detail.charAt(0).toUpperCase() + detail.slice(1) }
}

export function App() {
  const [saved] = useState(loadSession)
  const [map, setMap] = useState<MapData | null>(saved?.map ?? null)
  const [algorithms, setAlgorithms] = useState<[AlgorithmId, AlgorithmId]>(saved?.algorithms ?? ['astar', 'dijkstra'])
  const [race, setRace] = useState(saved?.race ?? false)
  const [options, setOptions] = useState<Options>(saved?.options ?? DEFAULT_OPTIONS)
  const [lab, setLab] = useState<LabId | null>(saved?.lab ?? null)
  const [labOptions, setLabOptions] = useState<LabOptions>(saved?.labOptions ?? DEFAULT_LAB_OPTIONS)
  const [labResult, setLabResult] = useState<{ id: LabId; result: LabResult } | null>(null)
  const [drawn, setDrawn] = useState<Change[]>([])
  const [speed, setSpeed] = useState(saved?.speed ?? 1)
  const [theme, setTheme] = useTheme()
  const [tool, setTool] = useState<ToolId>('ridge')
  const [size, setSize] = useState<MapSize>('medium')
  const [results, setResults] = useState<RunResult[]>([])
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [panel, setPanel] = useState(() => matchMedia('(min-width: 1000px)').matches)
  const [help, setHelp] = useState(false)
  const [dialog, setDialog] = useState<'library' | 'daily' | null>(null)
  const [note, setNote] = useState('')
  const account = useAccount(setNote)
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

  const interruption = useRef<Interruption | null>(null)
  const racing = race && !lab
  const active = useMemo(() => (race ? algorithms : algorithms.slice(0, 1)), [race, algorithms])
  const cells = map ? map.terrain.length : 0

  // One playhead per result; they are moved to the current position while rendering below.
  const playheads = useMemo(() => results.map((r) => new Playhead(r.trace, r.trace.length ? cells : 0)), [results, cells])
  const special = lab && labResult?.id === lab ? labResult.result : null
  const total = lab ? (special?.length ?? 0) : totalSteps(results, null)
  const finished = total > 0 && position >= total

  // On a D* Lite journey the map being looked at includes whatever has changed so far.
  const journey = useMemo(
    () => (special?.kind === 'dstar' && map ? dstarAt(special, map.start, position) : null),
    [special, map, position],
  )
  const changed = journey?.changes ?? 0
  const shownMap = useMemo(
    () => (map && special?.kind === 'dstar' ? mapAfter(map, special.changes.slice(0, changed)) : map),
    [map, special, changed],
  )

  /** Solve in the background, then play from the start or jump straight to the outcome. */
  const run = useCallback((how: 'play' | 'show', next: Setup, log?: (results: RunResult[], lab: { id: LabId; result: LabResult } | null) => void) => {
    setDrawn([])
    interruption.current = null
    const { lab } = next
    if (lab) {
      solver.current?.solveLab(next.map, lab, { ...next.labOptions, diagonal: next.options.diagonal }, [], (result) => {
        const animate = how === 'play' && !reducedMotion()
        log?.([], { id: lab, result })
        setLabResult({ id: lab, result })
        setPosition(animate ? 0 : restingPoint(result))
        setPlaying(animate)
      })
      return
    }
    solver.current?.solve(next.map, next.active, next.options, (found) => {
      log?.(found, null)
      const end = totalSteps(found, null)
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
      setLabResult(null)
      setPlaying(false)
      commitMap(next)
      run(how, { map: next, active, options, lab, labOptions })
    },
    [active, options, lab, labOptions, run, commitMap],
  )

  useEffect(() => {
    solver.current = new Solver()
    return () => solver.current?.dispose()
  }, [])

  useEffect(() => {
    document.title = 'PathFinder'
  }, [])

  // The first visit opens on generated terrain with a search already under way.
  const opened = useRef(false)
  useEffect(() => {
    if (opened.current && (results.length || labResult)) return
    opened.current = true
    const { width, height } = stageSize(stage.current!)
    const first = mapRef.current ?? generate(mapFor(width, height, 'medium'), 'terrain', randomSeed())
    commitMap(first)
    run('play', { map: first, active, options, lab, labOptions })
    // Runs once on load; later changes go through the handlers below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    // The tutorial's map is only borrowed; keep the person's own one saved.
    if (!map || tour) return
    const timer = setTimeout(() => saveSession({ map, algorithms, race, options, speed, lab, labOptions }), 300)
    return () => clearTimeout(timer)
  }, [map, algorithms, race, options, speed, lab, labOptions, tour])

  useEffect(() => {
    if (!playing) return
    const seconds = playSeconds(total, special)
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      // A frame's timestamp can fall just before the moment playback was started.
      const elapsed = Math.max(0, Math.min(0.1, (now - last) / 1000))
      last = now
      setPosition((p) => Math.min(total, p + (total / seconds) * speed * elapsed))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, total, speed, special])

  if (playing && finished) setPlaying(false)

  const seek = useCallback((to: number) => {
    setPlaying(false)
    setPosition(Math.max(0, Math.min(total, to)))
  }, [total])

  const start = () => {
    if (!map) return
    setRuns((n) => n + 1)
    run('play', { map, active, options, lab, labOptions }, (found, special) => {
      if (tour || found.some((r) => r.outcome === 'unsupported')) return
      const about = summarise(map, found, special)
      void encodeSession(session!).then((code) => account.addRun({ id: crypto.randomUUID(), code, at: new Date().toISOString(), ...about }))
    })
  }

  const session = useMemo(
    (): Session | null => map && { map, algorithms, race, options, speed, lab, labOptions },
    [map, algorithms, race, options, speed, lab, labOptions],
  )

  const togglePlay = () => {
    if (!total || finished) start()
    else setPlaying(!playing)
  }

  const change = (next: { algorithms?: [AlgorithmId, AlgorithmId]; race?: boolean; options?: Options; lab?: LabId | null; labOptions?: LabOptions }) => {
    const pair = next.algorithms ?? algorithms
    const both = next.race ?? race
    const rules = next.options ?? options
    // Choosing an ordinary algorithm leaves the specialist mode.
    const mode = next.lab !== undefined ? next.lab : next.algorithms || next.race !== undefined ? null : lab
    const labRules = next.labOptions ?? labOptions
    setLab(mode)
    if (next.labOptions) setLabOptions(labRules)
    if (mode !== lab) setLabResult(null)
    if (next.algorithms) setAlgorithms(pair)
    if (next.race !== undefined) setRace(both)
    if (next.options) setOptions(rules)
    setResults([])
    setPlaying(false)
    // Sliders and switches show their effect at once; a new line-up is worth watching.
    if (map) run(next.options || next.labOptions ? 'show' : 'play', { map, active: both ? pair : [pair[0]], options: rules, lab: mode, labOptions: labRules })
  }

  const strokeStart = () => {
    beforeStroke.current = mapRef.current
    interruption.current = null
    // A traveller that is under way, or stuck, deals with changes from where it stands.
    if (map && journey && shownMap && position > 0 && journey.walker !== map.goal) {
      const { moves: at, walker } = journey
      interruption.current = { at, walker, keep: drawn.filter((c) => c.at <= at), drawn: new Map(), map: shownMap, resume: playing }
    }
    setPlaying(false)
  }

  /** Returns false when the edit is not something a journey can absorb, such as moving a pin. */
  const interrupt = (now: Interruption, apply: (draft: MapData) => boolean): boolean => {
    const draft = cloneMap(now.map)
    if (!apply(draft)) return true
    if (draft.start !== now.map.start || draft.goal !== now.map.goal || draft.waypoints.join() !== now.map.waypoints.join()) return false
    draft.terrain[now.walker] = now.map.terrain[now.walker]
    draft.terrain.forEach((terrain, cell) => terrain !== now.map.terrain[cell] && now.drawn.set(cell, terrain))
    now.map = draft
    if (!now.drawn.size) return true
    const changes = [...now.keep, { at: now.at, cells: [...now.drawn.keys()], terrain: [...now.drawn.values()] }]
    setDrawn(changes)
    solver.current?.solveLab(mapRef.current!, 'dstar', { ...labOptions, diagonal: options.diagonal }, changes, (result) => {
      setLabResult({ id: 'dstar', result })
      if (result.kind === 'dstar') setPosition(afterDrawnChange(result))
    })
    return true
  }

  const edit = (apply: (draft: MapData) => boolean) => {
    if (interruption.current && interrupt(interruption.current, apply)) return
    const draft = cloneMap(mapRef.current!)
    if (!apply(draft)) return
    commitMap(draft)
    run('show', { map: draft, active, options, lab, labOptions })
  }

  const strokeEnd = () => {
    if (interruption.current?.resume) setPlaying(true)
    interruption.current = null
    if (beforeStroke.current && beforeStroke.current !== mapRef.current) {
      history.current.push(beforeStroke.current)
      setHistoryTick((t) => t + 1)
    }
    beforeStroke.current = null
  }

  const travel = (direction: 'undo' | 'redo') => {
    if (direction === 'undo' && lab === 'dstar' && drawn.length && map) {
      // Take back the last thing drawn in the traveller's way, and return to that moment.
      const fewer = drawn.slice(0, -1)
      setDrawn(fewer)
      setPlaying(false)
      solver.current?.solveLab(map, 'dstar', { ...labOptions, diagonal: options.diagonal }, fewer, (result) => {
        setLabResult({ id: 'dstar', result })
        if (result.kind === 'dstar') setPosition(momentOf(result, drawn[drawn.length - 1].at))
      })
      return
    }
    const next = map && history.current[direction](map)
    if (!next) return
    setHistoryTick((t) => t + 1)
    setPlaying(false)
    commitMap(next)
    run('show', { map: next, active, options, lab, labOptions })
  }

  const now: TourState | null = map && { map, race, finished, runs }
  if (tour && now && !tour.done && TOUR[tour.step].done?.(now, tour.before)) setTour({ ...tour, done: true })

  const goTo = (step: number) => tour && now && setTour({ ...tour, step, done: false, before: now })

  const load = (next: { map: MapData; algorithms: [AlgorithmId, AlgorithmId]; race: boolean; options: Options; lab: LabId | null; labOptions?: LabOptions }) => {
    solver.current?.cancel()
    commitMap(next.map)
    setAlgorithms(next.algorithms)
    setRace(next.race)
    setOptions(next.options)
    setLab(next.lab)
    if (next.labOptions) setLabOptions(next.labOptions)
    setLabResult(null)
    setDrawn([])
    setResults([])
    setPosition(0)
    setPlaying(false)
    setInspect(null)
  }

  /** Switch to a setup from a link, a saved map or the history. Undo brings back the map it replaced. */
  const open = async (code: string, message: string) => {
    const next = await decodeSession(code)
    if (!next) return setNote('That map can’t be read. The link may be incomplete.')
    if (tour) closeGuide()
    if (mapRef.current) history.current.push(mapRef.current)
    setHistoryTick((t) => t + 1)
    load(next)
    run('play', { ...next, active: next.race ? next.algorithms : [next.algorithms[0]] })
    setNote(message)
  }

  const openLink = useRef<() => void>(() => {})
  useEffect(() => {
    openLink.current = () => {
      const code = codeInHash(location.hash)
      if (!code) return
      window.history.replaceState(null, '', location.pathname + location.search)
      // Undo is forgotten when the tab closes, so the replaced map goes in the history too.
      if (session && (saved || history.current.canUndo)) {
        void encodeSession(session).then((mine) =>
          account.addRun({ id: crypto.randomUUID(), code: mine, at: new Date().toISOString(), title: 'Your earlier map', detail: 'Kept when you opened a shared one.' }),
        )
      }
      void open(code, 'Opened a shared map. Undo brings your own map back.')
    }
  })
  useEffect(() => {
    const follow = () => openLink.current()
    follow()
    addEventListener('hashchange', follow)
    return () => removeEventListener('hashchange', follow)
  }, [])

  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(''), 6000)
    return () => clearTimeout(timer)
  }, [note])

  const startTour = () => {
    if (!map) return
    const restore = tour?.restore ?? { map, algorithms, race, options, lab, history: history.current }
    const lesson = tourMap(map)
    history.current = new History()
    load({ map: lesson, algorithms: ['astar', 'dijkstra'], race: false, options: DEFAULT_OPTIONS, lab: null })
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
    run('show', { map: restore.map, active: restore.race ? restore.algorithms : [restore.algorithms[0]], options: restore.options, lab: restore.lab, labOptions })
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
      if (document.querySelector('dialog[open]') || target.closest('.popover-body')) return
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
      else if (key === 'v' && !lab) change({ race: !race })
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

  const scene = useMemo((): LabScene | null => (lab && special ? { id: lab, result: special, position } : null), [lab, special, position])

  const unsupported = (lab ? [] : active).filter((id) => getAlgorithm(id).needsUniform && !conditions.uniform)

  return (
    <div className={`app ${panel ? 'with-panel' : ''}`}>
      <header>
        <h1><a href="#/home" title="About PathFinder">PathFinder</a></h1>
        <div className="lineup">
          <AlgorithmPicker label="Algorithm" value={algorithms[0]} lab={lab} onLab={(id) => change({ lab: id })} conditions={conditions} onChange={(id) => change({ algorithms: [id, algorithms[1]] })} />
          {racing && (
            <>
              <span className="versus">vs</span>
              <AlgorithmPicker label="Second algorithm" value={algorithms[1]} conditions={conditions} onChange={(id) => change({ algorithms: [algorithms[0], id] })} />
            </>
          )}
          {!lab && (
            <button type="button" className="btn" data-tour="race" aria-pressed={race} title="Race two algorithms (V)" onClick={() => change({ race: !race })}>
              Race
            </button>
          )}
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
          <button type="button" className="icon-btn" aria-label="Undo" title="Undo (Ctrl Z)" disabled={!history.current.canUndo && !drawn.length} onClick={() => travel('undo')}>
            <Icon name="undo" />
          </button>
          <button type="button" className="icon-btn" aria-label="Redo" title="Redo (Ctrl Shift Z)" disabled={!history.current.canRedo} onClick={() => travel('redo')}>
            <Icon name="redo" />
          </button>
          <ShareMenu
            account={account}
            getCode={() => encodeSession(session!)}
            picture={map && (special || (results.length > 0 && !lab)) ? { map, theme, results, lab: lab && special ? { id: lab, result: special } : null } : null}
            position={position}
            say={setNote}
          />
          <button type="button" className="icon-btn" aria-label="Help and tutorial" title="Help and tutorial (?)" onClick={() => setHelp(true)}>
            <Icon name="help" />
          </button>
          <button type="button" className="icon-btn" aria-label="Details" title="Details" aria-pressed={panel} onClick={() => setPanel(!panel)}>
            <Icon name="panel" />
          </button>
          <MainMenu
            account={account}
            theme={theme}
            onTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            onDaily={() => setDialog('daily')}
            onLibrary={() => setDialog('library')}
          />
        </div>
      </header>

      <section className="contents" aria-label="Drawing">
        <ToolRail tool={tool} onTool={setTool} />
      </section>

      <main ref={stage} className={racing ? `race ${map && map.w > map.h ? 'wide' : ''}` : ''}>
        {shownMap && lab && (
          <div className="lane">
            <MapView
              label={getLab(lab).name}
              map={shownMap}
              lane={null}
              lab={scene}
              position={position}
              reveal={0}
              theme={theme}
              tool={tool}
              canInspect={!playing && !!scene}
              viewReset={viewReset}
              onStrokeStart={strokeStart}
              onEdit={edit}
              onStrokeEnd={strokeEnd}
              onHover={(cell) => setInspect(cell < 0 ? null : { lane: 0, cell })}
            />
          </div>
        )}
        {map && !lab &&
          active.map((id, i) => {
            const lane = lanes[i]
            return (
              <div className="lane" key={i}>
                {race && <p className="lane-name">{getAlgorithm(id).name}</p>}
                <MapView
                  label={getAlgorithm(id).name}
                  map={map}
                  lane={lane}
                  position={position}
                  reveal={lane ? revealAt(lane.result, position) : 0}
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

      <section className="below" aria-label="Map key">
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
        {lab && map && <p className="say">{scene ? describe(lab, scene.result, map, position).say : 'Working it out…'}</p>}
        <ColourKey theme={theme} algorithms={active} lab={lab} tool={tool} />
      </section>

      {panel && (
        <aside aria-label="Details">
          <button type="button" className="icon-btn sheet-close" aria-label="Close details" onClick={() => setPanel(false)}>
            <Icon name="close" />
          </button>
          {shownMap && lab && (
            <LabPanel
              id={lab}
              scene={scene}
              map={shownMap}
              options={options}
              labOptions={labOptions}
              onOptions={(next) => change({ options: { ...options, ...next } })}
              onLabOptions={(next) => change({ labOptions: { ...labOptions, ...next } })}
              onShuffle={() => {
                const next = { ...labOptions, seed: randomSeed() }
                setLabOptions(next)
                run('play', { map: map!, active, options, lab, labOptions: next })
              }}
              inspect={playing ? -1 : (inspect?.cell ?? -1)}
            />
          )}
          {map && !lab && (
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

      <section className="contents" aria-label="Playback">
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
      </section>
      {dialog === 'library' && (
        <Library
          account={account}
          theme={theme}
          say={setNote}
          onClose={() => setDialog(null)}
          onOpen={(code) => {
            setDialog(null)
            void open(code, 'Opened. Undo brings back the map you had.')
          }}
        />
      )}
      {dialog === 'daily' && <DailyMap account={account} theme={theme} onClose={() => setDialog(null)} />}
      {note && <p className="toast" role="status" popover="manual" ref={(el) => el?.showPopover()}>{note}</p>}
      {help && <Shortcuts onClose={() => setHelp(false)} onTutorial={startTour} />}
    </div>
  )
}
