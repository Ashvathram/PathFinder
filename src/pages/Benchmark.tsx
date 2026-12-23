import { useEffect, useRef, useState } from 'react'
import { entrants, MAPS, summarise, type Ground, type Measure, type Row, type Score } from '../bench/bench'
import { randomSeed } from '../core/rng'
import { getAlgorithm } from '../engine/registry'
import { Page } from '../ui/Page'
import { useTheme } from '../ui/useTheme'

const MEASURES: Record<Measure, { name: string; about: string; show(value: number): string }> = {
  explored: { name: 'Cells explored', about: 'Lower means less searching. Repeat visits count.', show: (v) => Math.round(v).toLocaleString() },
  cost: { name: 'Route cost', about: '1× is the cheapest route along the grid. Theta* can go below that by cutting corners.', show: (v) => `${v.toFixed(2)}×` },
  ms: { name: 'Search time', about: 'On this device, in milliseconds.', show: (v) => (v < 0.01 ? '<0.01' : v < 1 ? v.toFixed(2) : v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString()) },
}
const KEYS = Object.keys(MEASURES) as Measure[]

export function Benchmark() {
  const [theme, setTheme] = useTheme()
  const [ground, setGround] = useState<Ground>('ridges')
  const [measure, setMeasure] = useState<Measure>('explored')
  const [seed, setSeed] = useState(randomSeed)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<{ ground: Ground; rows: Row[] } | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const worker = new Worker(new URL('../bench/worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<{ done: number; scores: Score[] }>) => {
      setProgress(data.done)
      if (data.done === MAPS) setResult({ ground, rows: summarise(data.scores) })
    }
    worker.onerror = () => setFailed(true)
    worker.postMessage({ ground, seed })
    return () => worker.terminate()
  }, [ground, seed])

  const again = (next: Ground) => {
    setProgress(0)
    setFailed(false)
    setResult(null)
    setGround(next)
    setSeed(randomSeed())
  }
  const running = !result && !failed

  return (
    <Page title="Benchmark | PathFinder" here="#/benchmark" theme={theme} onTheme={setTheme}>
      <section className="band">
        <h1>Benchmark</h1>
        <p className="lead">
          {entrants(ground).length} algorithms, the same {MAPS} random maps of 45 by 31 cells, run in your browser.
        </p>
        <div className="bench-controls">
          <div className="segments" role="group" aria-label="Kind of map">
            <button type="button" aria-pressed={ground === 'ridges'} onClick={() => ground !== 'ridges' && again('ridges')}>Ridges only</button>
            <button type="button" aria-pressed={ground === 'terrain'} onClick={() => ground !== 'terrain' && again('terrain')}>Mixed terrain</button>
          </div>
          <button type="button" className="btn" disabled={running} onClick={() => again(ground)}>Run on new maps</button>
        </div>
        <div role="status" className="bench-status">
          {running && (
            <>
              <p>Searching map {Math.min(progress + 1, MAPS)} of {MAPS}…</p>
              <progress max={MAPS} value={progress} aria-label="Benchmark progress" />
            </>
          )}
          {failed && <p>The benchmark couldn’t run in this browser.</p>}
        </div>
        {result && (
          <>
            <div className="segments bench-measure" role="group" aria-label="What to compare">
              {KEYS.map((key) => (
                <button key={key} type="button" aria-pressed={key === measure} onClick={() => setMeasure(key)}>{MEASURES[key].name}</button>
              ))}
            </div>
            <SpreadChart rows={result.rows} measure={measure} />
            <Notes ground={result.ground} rows={result.rows} />
            <BenchTable rows={result.rows} />
          </>
        )}
      </section>
    </Page>
  )
}

const STEPS = [1, 2, 5]

/** Median and middle 80% for each algorithm, best first, on a log scale because results differ a thousandfold. */
function SpreadChart({ rows, measure }: { rows: Row[]; measure: Measure }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [active, setActive] = useState<number | null>(null)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  const { name, about, show } = MEASURES[measure]
  const shown = rows.filter((r) => r[measure]).sort((a, b) => a[measure]!.middle - b[measure]!.middle)
  const lows = shown.map((r) => Math.max(0.001, r[measure]!.low))
  const highs = shown.map((r) => r[measure]!.high)
  const from = Math.log10(Math.min(...lows)) - 0.04
  const to = Math.log10(Math.max(...highs)) + 0.04
  const names = width < 560 ? 142 : 160
  const right = 56
  const rowHeight = 32
  const height = shown.length * rowHeight + 30
  const x = (value: number) => names + ((Math.log10(Math.max(0.001, value)) - from) / Math.max(0.05, to - from)) * (width - names - right)
  const all = Array.from({ length: 9 }, (_, i) => i - 3).flatMap((p) => STEPS.map((s) => s * 10 ** p)).filter((t) => Math.log10(t) >= from && Math.log10(t) <= to)
  // Drop ticks that would crowd each other.
  const ticks = all.filter((t) => all.length <= 5 || /^0?\.?0*1/.test(String(t)))
  const row = active === null ? null : shown[active]

  return (
    <figure className="chart spread">
      <figcaption>
        <strong>{name}</strong>
        <span>
          {row
            ? `${getAlgorithm(row.algorithm).name}: median ${show(row[measure]!.middle)}, usually ${show(row[measure]!.low)} to ${show(row[measure]!.high)}`
            : about}
        </span>
      </figcaption>
      <div ref={box}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={`${name}, median per algorithm, best first. The table below has every number.`} onPointerLeave={() => setActive(null)}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={x(t)} x2={x(t)} y1={0} y2={height - 24} />
                <text x={x(t)} y={height - 6} textAnchor="middle">{t.toLocaleString(undefined, { maximumFractionDigits: 3 })}{measure === 'cost' ? '×' : ''}</text>
              </g>
            ))}
            {shown.map((r, i) => {
              const s = r[measure]!
              const y = i * rowHeight + rowHeight / 2
              return (
                <g key={r.algorithm} className={active === i ? 'on' : undefined} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)}>
                  <rect className="spread-hit" x={0} y={i * rowHeight} width={width} height={rowHeight} />
                  <text className="spread-name" x={0} y={y + 5}>{getAlgorithm(r.algorithm).name}</text>
                  <rect className="spread-range" x={x(s.low)} y={y - 5} width={Math.max(2, x(s.high) - x(s.low))} height={10} rx={4} />
                  <circle className="spread-dot" cx={x(s.middle)} cy={y} r={6} />
                  <text className="spread-value" x={width} y={y + 5} textAnchor="end">{show(s.middle)}</text>
                </g>
              )
            })}
          </svg>
        )}
      </div>
      <p className="chart-note"><b className="note-dot" /> Median <b className="note-range" /> Middle 80% of maps, on a log scale</p>
    </figure>
  )
}

function Notes({ ground, rows }: { ground: Ground; rows: Row[] }) {
  const missed = rows.filter((r) => r.solved < r.maps)
  const get = (id: string) => rows.find((r) => r.algorithm === id)?.explored?.middle
  const [a, d] = [get('astar'), get('dijkstra')]
  return (
    <div className="bench-notes">
      {a && d && <p>A* typically explored {Math.round(a).toLocaleString()} cells where Dijkstra needed {Math.round(d).toLocaleString()}, and both always found the cheapest route.</p>}
      {missed.length > 0 && (
        <p>
          {missed.map((r) => `${getAlgorithm(r.algorithm).name} found a route on ${r.solved} of ${r.maps} maps`).join(', and ')}. {missed.length > 1 ? 'Their figures leave' : 'Its figures leave'} out the rest, which makes them look better than they are.
        </p>
      )}
      {ground === 'terrain' && <p>Jump Point Search and Theta* sit this one out, because they need all open ground to cost the same.</p>}
    </div>
  )
}

function BenchTable({ rows }: { rows: Row[] }) {
  return (
    <div className="bench-table" tabIndex={0} role="region" aria-label="All results">
      <table>
        <caption>Medians over solved maps</caption>
        <thead><tr><th scope="col">Algorithm</th><th scope="col">Solved</th><th scope="col">Cells explored</th><th scope="col">Route cost</th><th scope="col">Time (ms)</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.algorithm}>
              <th scope="row">{getAlgorithm(r.algorithm).name}</th>
              <td>{r.solved} of {r.maps}</td>
              {KEYS.map((key) => <td key={key}>{r[key] ? MEASURES[key].show(r[key].middle) : 'None'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
