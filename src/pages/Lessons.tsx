import { useMemo, useState } from 'react'
import { cloneMap } from '../core/map'
import { DEFAULT_OPTIONS } from '../core/storage'
import { revealAt } from '../engine/playback'
import { getAlgorithm } from '../engine/registry'
import { LESSONS, type Lesson, type Step } from '../lessons/lessons'
import { finishedLessons, finishLesson } from '../lessons/progress'
import type { Theme } from '../render/palette'
import { encodeSession } from '../share/code'
import { DEFAULT_LAB_OPTIONS } from '../labs/types'
import { Icon } from '../ui/icons'
import { MapView } from '../ui/MapView'
import { Page } from '../ui/Page'
import { TOOLS, type ToolId } from '../ui/tools'
import { useSearch } from '../ui/useSearch'
import { useTheme } from '../ui/useTheme'

export function Lessons({ id }: { id?: string }) {
  const [theme, setTheme] = useTheme()
  const lesson = LESSONS.find((l) => l.id === id)
  return (
    <Page title={`${lesson ? lesson.title : 'Lessons'} | PathFinder`} here="#/lessons" theme={theme} onTheme={setTheme} className="lessons">
      {lesson ? <Walkthrough key={lesson.id} lesson={lesson} theme={theme} /> : <Contents />}
    </Page>
  )
}

function Contents() {
  const done = finishedLessons()
  return (
    <section className="band">
      <h1>Lessons</h1>
      <p className="lead">Each one takes a couple of minutes: watch a search, make a guess, then try it on the map yourself.</p>
      <ol className="lesson-list">
        {LESSONS.map((l) => (
          <li key={l.id}>
            <a href={`#/lessons/${l.id}`}>
              <strong>{l.title}</strong>
              <span>{l.summary}</span>
              {done.includes(l.id) && <em><Icon name="check" size={18} /> Done</em>}
            </a>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Walkthrough({ lesson, theme }: { lesson: Lesson; theme: Theme }) {
  const [at, setAt] = useState(0)
  const following = LESSONS[LESSONS.indexOf(lesson) + 1]
  const last = at === lesson.steps.length - 1
  return (
    <StepView
      key={at}
      lesson={lesson}
      step={lesson.steps[at]}
      number={at + 1}
      theme={theme}
      onBack={at ? () => setAt(at - 1) : undefined}
      forward={
        last ? (
          <a className="btn primary" href={following ? `#/lessons/${following.id}` : '#/app'} onClick={() => finishLesson(lesson.id)}>
            {following ? 'Next lesson' : 'Finish and open the map'}
          </a>
        ) : (
          <button type="button" className="btn primary" onClick={() => setAt(at + 1)}>Next</button>
        )
      }
    />
  )
}

interface StepProps {
  lesson: Lesson
  step: Step
  number: number
  theme: Theme
  onBack?(): void
  forward: React.ReactNode
}

function StepView({ lesson, step, number, theme, onBack, forward }: StepProps) {
  const { ask, task, after, algorithms } = step
  const [map, setMap] = useState(step.map)
  const [weight, setWeight] = useState(step.options?.weight ?? DEFAULT_OPTIONS.weight)
  const [guess, setGuess] = useState<number | null>(null)
  const [erasing, setErasing] = useState(false)
  const [solved, setSolved] = useState(false)
  const options = useMemo(() => ({ ...DEFAULT_OPTIONS, ...step.options, weight }), [step, weight])
  const search = useSearch(map, algorithms, options, ask ? 'wait' : 'play')
  const { results, lanes, position, finished } = search

  const drawing = task && task.tool !== 'weight'
  if (task && !solved && finished && results.length === algorithms.length && task.done(results, map)) setSolved(true)
  const holds = !!task && results.length === algorithms.length && task.done(results, map)
  const tool: ToolId = !drawing ? 'inspect' : erasing ? 'erase' : (task.tool as ToolId)

  const openInApp = async () => {
    const code = await encodeSession({
      map,
      algorithms: [algorithms[0], algorithms[1] ?? 'dijkstra'],
      race: algorithms.length > 1,
      options,
      speed: 1,
      lab: null,
      labOptions: DEFAULT_LAB_OPTIONS,
    })
    location.hash = `m=${code}`
  }

  return (
    <div className="lesson">
      <div className="lesson-words">
        <p className="lesson-name"><a href="#/lessons">Lessons</a> / {lesson.title}</p>
        <h1>{step.title}</h1>
        <p>{step.text}</p>

        {ask && (
          <fieldset className="guess">
            <legend>{ask.question}</legend>
            {ask.choices.map((choice, i) => (
              <button
                key={choice}
                type="button"
                className="btn wide"
                disabled={guess !== null && i !== guess && i !== ask.answer}
                aria-pressed={guess === i}
                onClick={() => {
                  if (guess !== null) return
                  setGuess(i)
                  search.play()
                }}
              >
                {choice}
                {guess !== null && finished && i === ask.answer && <Icon name="check" size={18} />}
              </button>
            ))}
          </fieldset>
        )}

        {task?.tool === 'weight' && (
          <label className="weight">
            <span>Weight <b>{weight}</b></span>
            <input type="range" min={1} max={5} step={0.5} value={weight} onChange={(e) => setWeight(+e.target.value)} />
          </label>
        )}
        {drawing && (
          <div className="intro-actions lesson-draw">
            <button type="button" className="btn" aria-pressed={!erasing} onClick={() => setErasing(false)}>{TOOLS.find((t) => t.id === task.tool)!.name}</button>
            <button type="button" className="btn" aria-pressed={erasing} onClick={() => setErasing(true)}>Erase</button>
            <button type="button" className="btn" onClick={() => setMap(step.map())}>Start over</button>
          </div>
        )}

        <div aria-live="polite" className="lesson-result">
          {finished && after && (!ask || guess !== null) && (
            <p>{ask && <strong>{guess === ask.answer ? 'Right. ' : 'Not this time. '}</strong>}{after(results)}</p>
          )}
          {solved && holds && <p><strong>Done. </strong>{task!.praise(results)}</p>}
          {task && results.some((r) => r.outcome !== 'found') && <p>Nothing can get through now. Erase a gap.</p>}
        </div>

        <div className="lesson-nav">
          <span>Step {number} of {lesson.steps.length}</span>
          {onBack && <button type="button" className="btn" onClick={onBack}>Back</button>}
          {forward}
        </div>
      </div>

      <div className={`lesson-maps ${algorithms.length > 1 ? 'two' : ''}`}>
        {algorithms.map((id, i) => (
          <figure key={id}>
            <figcaption>
              <strong>{getAlgorithm(id).name}</strong>
              {finished && lanes[i]?.result.outcome === 'found' && (
                <span>{lanes[i]!.result.expanded} explored, cost {Math.round(lanes[i]!.result.cost)}</span>
              )}
            </figcaption>
            <div className="lesson-map" style={{ aspectRatio: `${map.w} / ${map.h}` }}>
              <MapView
                label={getAlgorithm(id).name}
                map={map}
                lane={lanes[i]}
                position={position}
                reveal={lanes[i] ? revealAt(lanes[i]!.result, position) : 0}
                theme={theme}
                tool={tool}
                canInspect={finished && !drawing}
                canZoom={false}
                viewReset={0}
                onStrokeStart={() => {}}
                onEdit={(edit) => drawing && setMap((now) => {
                  const draft = cloneMap(now)
                  return edit(draft) ? draft : now
                })}
                onStrokeEnd={() => {}}
                onHover={() => {}}
              />
            </div>
          </figure>
        ))}
        <div className="lesson-tools">
          <button type="button" className="btn" disabled={!!ask && guess === null} onClick={() => search.play()}><Icon name="restart" size={18} /> Replay</button>
          <button type="button" className="btn" onClick={() => void openInApp()}>Open this on the map page</button>
        </div>
      </div>
    </div>
  )
}
