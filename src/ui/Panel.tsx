import { useState } from 'react'
import type { MapData } from '../core/map'
import { getAlgorithm, type AlgorithmId, type Conditions } from '../engine/registry'
import type { Options, RunResult } from '../engine/run'
import { CellFacts } from './CellFacts'
import { formatCost, formatMs } from './format'
import { Icon } from './icons'
import type { Lane } from './MapView'

interface Props {
  algorithms: AlgorithmId[]
  lanes: (Lane | null)[]
  conditions: Conditions
  options: Options
  onOptions(change: Partial<Options>): void
  map: MapData
  finished: boolean
  inspect: { lane: number; cell: number } | null
}

const FAILED: Record<Exclude<RunResult['outcome'], 'found'>, string> = {
  blocked: 'No way through. Ridges cut off the goal or a waypoint.',
  missed: 'A route exists, but this search threw it away. Try a wider beam.',
  'gave-up': 'Stopped after 300,000 steps. This map is too hard for it.',
  unsupported: 'Needs ground where every cell costs the same.',
}

function Report({ id, lane, conditions }: { id: AlgorithmId; lane: Lane | null; conditions: Conditions }) {
  const algorithm = getAlgorithm(id)
  const { best, text } = algorithm.guarantee(conditions)
  const result = lane?.result
  const done = !!lane && lane.playhead.position >= lane.playhead.trace.length
  const found = done && result?.outcome === 'found'
  const over = found && result.bestCost > 0 ? result.cost / result.bestCost - 1 : 0
  return (
    <section className="report">
      <h2>{algorithm.name}</h2>
      <p className={best ? 'promise good' : 'promise'}>
        <Icon name={best ? 'check' : 'approx'} size={16} />
        {text}
      </p>
      {done && result && result.outcome !== 'found' ? (
        <p className="warn">{FAILED[result.outcome]}</p>
      ) : (
        <dl className="stats">
          <div>
            <dt>Route cost</dt>
            <dd>{found ? formatCost(result.cost) : '–'}</dd>
            {found && (
              <dd className="note">
                {over > 0.0005
                  ? `${Math.max(1, Math.round(over * 100)).toLocaleString()}% over the best`
                  : over < -0.0005
                    ? 'Beats any grid route'
                    : 'Best possible'}
              </dd>
            )}
          </div>
          <div>
            <dt>Cells explored</dt>
            <dd>{lane ? lane.playhead.expanded.toLocaleString() : '–'}</dd>
            {lane && lane.playhead.passes > 1 && <dd className="note">Pass {lane.playhead.passes.toLocaleString()}</dd>}
          </div>
          <div>
            <dt>Route length</dt>
            <dd>{found ? formatCost(result.length) : '–'}</dd>
          </div>
          <div>
            <dt>Search time</dt>
            <dd>{found ? formatMs(result.ms) : '–'}</dd>
          </div>
        </dl>
      )}
    </section>
  )
}

function verdict(lanes: (Lane | null)[]): string | null {
  const [a, b] = lanes.map((lane) => lane?.result)
  if (!a || !b || a.outcome !== 'found' || b.outcome !== 'found') return null
  const [nameA, nameB] = [a, b].map((r) => getAlgorithm(r.algorithm).name)
  const leaner = a.expanded <= b.expanded ? nameA : nameB
  const fewer = Math.round((1 - Math.min(a.expanded, b.expanded) / Math.max(a.expanded, b.expanded)) * 100)
  const effort = fewer < 5 ? 'Both explored about as much' : `${leaner} explored ${fewer}% fewer cells`
  if (Math.abs(a.cost - b.cost) < 0.01) return `${effort}, and the routes cost the same.`
  const cheaper = a.cost < b.cost ? nameA : nameB
  return fewer >= 5 && leaner === cheaper
    ? `${effort} and found the cheaper route.`
    : `${effort}, but ${cheaper} found the cheaper route.`
}

export function Panel({ algorithms, lanes, conditions, options, onOptions, map, finished, inspect }: Props) {
  const [chosen, setChosen] = useState(0)
  const shown = Math.min(chosen, algorithms.length - 1)
  const code = getAlgorithm(algorithms[shown]).pseudocode
  const line = lanes[shown]?.playhead.line ?? -1
  const settings = new Set(algorithms.map((id) => getAlgorithm(id).setting))
  const inspected = inspect ? lanes[inspect.lane] : null
  const summary = finished && algorithms.length > 1 ? verdict(lanes) : null

  return (
    <>
      {summary && <p className="verdict" role="status">{summary}</p>}
      {algorithms.map((id, i) => (
        <Report key={i} id={id} lane={lanes[i]} conditions={conditions} />
      ))}

      <section>
        <h3>Rules</h3>
        <label className="switch">
          <input
            id="diagonal"
            type="checkbox"
            checked={options.diagonal}
            onChange={(e) => onOptions({ diagonal: e.target.checked })}
          />
          <span>Allow diagonal moves</span>
        </label>
        {map.waypoints.length > 1 && (
          <label className="switch">
            <input
              id="best-order"
              type="checkbox"
              checked={options.bestOrder}
              onChange={(e) => onOptions({ bestOrder: e.target.checked })}
            />
            <span>
              Visit waypoints in the best order
              {options.bestOrder && map.waypoints.length > 11 && <small>Approximate above 11 waypoints</small>}
            </span>
          </label>
        )}
        {settings.has('weight') && (
          <label className="slider">
            <span>Estimate weight <output>{options.weight}×</output></span>
            <input id="weight" type="range" min={1} max={5} step={0.5} value={options.weight} onChange={(e) => onOptions({ weight: +e.target.value })} />
          </label>
        )}
        {settings.has('beam') && (
          <label className="slider">
            <span>Beam width <output>{options.beam} cells</output></span>
            <input id="beam" type="range" min={1} max={30} value={options.beam} onChange={(e) => onOptions({ beam: +e.target.value })} />
          </label>
        )}
      </section>

      <section>
        <div>
          <h3>What it's doing</h3>
          {algorithms.length > 1 && (
            <div className="segments small">
              {algorithms.map((id, i) => (
                <button key={i} type="button" aria-pressed={i === shown} onClick={() => setChosen(i)}>
                  {getAlgorithm(id).name}
                </button>
              ))}
            </div>
          )}
        </div>
        <ol className="code">
          {code.map((text, i) => (
            <li key={i} aria-current={i === line ? 'step' : undefined}>
              {text}
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h3>Under the cursor</h3>
        {inspected && inspect && inspect.cell >= 0 && inspect.cell < map.terrain.length ? (
          <CellFacts map={map} cell={inspect.cell} playhead={inspected.playhead} />
        ) : (
          <p className="quiet">Pause or finish a run, then point at a cell to see what the search knew about it.</p>
        )}
      </section>
    </>
  )
}
