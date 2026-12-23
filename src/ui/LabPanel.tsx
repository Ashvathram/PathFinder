import type { MapData } from '../core/map'
import type { Options } from '../engine/run'
import { getLab } from '../labs/catalogue'
import { describe, learnAt } from '../labs/describe'
import type { LabId, LabOptions } from '../labs/types'
import { Icon } from './icons'
import { LabFacts, type LabScene } from './LabFacts'
import { LearnChart } from './LearnChart'

interface Props {
  id: LabId
  scene: LabScene | null
  map: MapData
  options: Options
  labOptions: LabOptions
  onOptions(change: Partial<Options>): void
  onLabOptions(change: Partial<LabOptions>): void
  onShuffle(): void
  inspect: number
}

export function LabPanel({ id, scene, map, options, labOptions, onOptions, onLabOptions, onShuffle, inspect }: Props) {
  const lab = getLab(id)
  const report = scene && describe(id, scene.result, map, scene.position)
  const learned = scene?.result.kind === 'learn' && scene.result.rounds > 0 ? scene.result : null
  return (
    <>
      <section className="report">
        <h2>{lab.name}</h2>
        <p className={lab.promise.best ? 'promise good' : 'promise'}>
          <Icon name={lab.promise.best ? 'check' : 'approx'} size={16} />
          {lab.promise.text}
        </p>
        {report && !report.stats.length && <p className="warn">{report.say}</p>}
        <dl className="stats">
          {report?.stats.map(({ name, value, note }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
              {note && <dd className="note">{note}</dd>}
            </div>
          ))}
        </dl>
      </section>

      {learned && scene && (
        <section>
          <LearnChart costs={learned.costs} done={learnAt(learned, scene.position).done} optimal={learned.optimal} />
        </section>
      )}

      <section>
        <h3>Rules</h3>
        {lab.note && <p className="quiet">{lab.note}</p>}
        {map.waypoints.length > 0 && <p className="quiet">Waypoints are ignored in this mode.</p>}
        {id === 'dstar' && (
          <label className="switch">
            <input id="surprises" type="checkbox" checked={labOptions.surprises} onChange={(e) => onLabOptions({ surprises: e.target.checked })} />
            <span>Drop surprise ridges in its way</span>
          </label>
        )}
        {lab.diagonal && (
          <label className="switch">
            <input id="diagonal" type="checkbox" checked={options.diagonal} onChange={(e) => onOptions({ diagonal: e.target.checked })} />
            <span>Allow diagonal moves</span>
          </label>
        )}
        {lab.sliders.map(({ key, label, min, max, step, show }) => (
          <label className="slider" key={key}>
            <span>{label} <output>{show(labOptions[key])}</output></span>
            <input id={key} type="range" min={min} max={max} step={step} value={labOptions[key]} onChange={(e) => onLabOptions({ [key]: +e.target.value })} />
          </label>
        ))}
        {lab.random && (id !== 'dstar' || labOptions.surprises) && (
          <button type="button" className="btn wide shuffle" onClick={onShuffle}>
            Try a different random run
          </button>
        )}
      </section>

      <section>
        <h3>What it's doing</h3>
        <ol className="code">
          {lab.pseudocode.map((text, i) => (
            <li key={i} aria-current={i === report?.line ? 'step' : undefined}>{text}</li>
          ))}
        </ol>
      </section>

      <section>
        <h3>Under the cursor</h3>
        {scene && inspect >= 0 && inspect < map.terrain.length ? (
          <LabFacts map={map} cell={inspect} scene={scene} />
        ) : (
          <p className="quiet">Pause, then point at a cell.</p>
        )}
      </section>
    </>
  )
}
