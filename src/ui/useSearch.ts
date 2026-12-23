import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { MapData } from '../core/map'
import { Solver } from '../engine/client'
import { playSeconds, totalSteps } from '../engine/playback'
import type { AlgorithmId } from '../engine/registry'
import type { Options, RunResult } from '../engine/run'
import { Playhead } from '../engine/trace'
import type { Lane } from './MapView'

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Runs algorithms on a map and plays them back.
 * The first result plays, or waits at the start; after that, changes show their outcome at once.
 */
export function useSearch(map: MapData, algorithms: AlgorithmId[], options: Options, opening: 'play' | 'wait') {
  const [results, setResults] = useState<RunResult[]>([])
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const solver = useRef<Solver | null>(null)
  const next = useRef<'play' | 'wait' | 'show'>(opening)

  useEffect(() => {
    solver.current = new Solver()
    return () => solver.current?.dispose()
  }, [])

  const names = algorithms.join()
  useEffect(() => {
    solver.current!.solve(map, names.split(',') as AlgorithmId[], options, (found) => {
      const how = next.current === 'play' && reducedMotion() ? 'show' : next.current
      next.current = 'show'
      setResults(found)
      setPosition(how === 'show' ? totalSteps(found, null) : 0)
      setPlaying(how === 'play')
    })
  }, [map, names, options])

  const total = totalSteps(results, null)
  const finished = total > 0 && position >= total
  useEffect(() => {
    if (!playing) return
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const elapsed = Math.max(0, Math.min(0.1, (now - last) / 1000))
      last = now
      setPosition((p) => Math.min(total, p + (total / playSeconds(total, null)) * elapsed))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, total])
  if (playing && finished) setPlaying(false)

  const size = map.terrain.length
  const playheads = useMemo(() => results.map((r) => new Playhead(r.trace, r.trace.length ? size : 0)), [results, size])
  playheads.forEach((head) => head.seek(position))
  const lanes: (Lane | null)[] = algorithms.map((id, i) =>
    results[i]?.algorithm === id ? { result: results[i], playhead: playheads[i] } : null,
  )

  /** Play from the beginning, now or as soon as a changed line-up has been worked out. */
  const play = useCallback((changed = false) => {
    if (changed) next.current = 'play'
    else {
      setPosition(reducedMotion() ? Infinity : 0)
      setPlaying(!reducedMotion())
    }
  }, [])

  return { results, lanes, position, finished, playing, play, toggle: () => (finished ? play() : setPlaying(!playing)) }
}
