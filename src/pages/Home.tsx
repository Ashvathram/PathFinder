import { useEffect, useState } from 'react'
import { HAS_SERVER } from '../account/enabled'
import { generate } from '../core/generate'
import { cloneMap, createMap } from '../core/map'
import { DEFAULT_OPTIONS } from '../core/storage'
import { revealAt } from '../engine/playback'
import { ALGORITHMS, getAlgorithm, type AlgorithmId } from '../engine/registry'
import { LABS } from '../labs/catalogue'
import { LESSONS } from '../lessons/lessons'
import { formatCost } from '../ui/format'
import { Icon } from '../ui/icons'
import { MapView } from '../ui/MapView'
import { Page } from '../ui/Page'
import { reducedMotion, useSearch } from '../ui/useSearch'
import { useTheme } from '../ui/useTheme'

const FEATURED: AlgorithmId[] = ['astar', 'dijkstra', 'greedy']
const HOLD = 3200
// Maps where each algorithm's character shows: Greedy pays dearly and Dijkstra looks everywhere.
const HERO_SEED = { wide: 58, tall: 45 }

const families = [
  ...['Classics', 'A* variants', 'Grid specialists'].map((name) => ({ name, items: ALGORITHMS.filter((a) => a.family === name) })),
  ...[...new Set(LABS.map((l) => l.family))].map((name) => ({ name, items: LABS.filter((l) => l.family === name) })),
]

export function Home() {
  const [theme, setTheme] = useTheme()
  const [map, setMap] = useState(() =>
    innerWidth < 700 ? generate(createMap(19, 23), 'terrain', HERO_SEED.tall) : generate(createMap(61, 21), 'terrain', HERO_SEED.wide),
  )
  const [shown, setShown] = useState<AlgorithmId>('astar')
  // The demo moves through the algorithms by itself until someone takes over.
  const [touring, setTouring] = useState(() => !reducedMotion())
  const search = useSearch(map, [shown], DEFAULT_OPTIONS, 'play')
  const { play, finished, position } = search
  const lane = search.lanes[0]

  useEffect(() => {
    if (!touring || !finished) return
    const timer = setTimeout(() => {
      play(true)
      setShown(FEATURED[(FEATURED.indexOf(shown) + 1) % FEATURED.length])
    }, HOLD)
    return () => clearTimeout(timer)
  }, [touring, finished, shown, play])

  const pick = (id: AlgorithmId) => {
    setTouring(false)
    if (id === shown) play()
    else {
      play(true)
      setShown(id)
    }
  }
  const moving = search.playing || (touring && finished)
  const result = lane?.result

  return (
    <Page title="PathFinder: watch algorithms find their way" theme={theme} onTheme={setTheme} className="home">
      <section className="hero" aria-label="Live demonstration">
        <div className="hero-map">
          <MapView
            label={getAlgorithm(shown).name}
            map={map}
            lane={lane}
            position={position}
            reveal={lane ? revealAt(lane.result, position) : 0}
            theme={theme}
            tool="ridge"
            canInspect={false}
            canZoom={false}
            viewReset={0}
            onStrokeStart={() => setTouring(false)}
            onEdit={(edit) => setMap((now) => {
              const draft = cloneMap(now)
              return edit(draft) ? draft : now
            })}
            onStrokeEnd={() => {}}
            onHover={() => {}}
          />
        </div>
        <div className="hero-strip">
          <button
            type="button"
            className="icon-btn strong"
            aria-label={moving ? 'Pause the demonstration' : 'Play the demonstration'}
            onClick={() => {
              setTouring(false)
              // Between runs there is nothing to pause but the tour itself.
              if (!(touring && finished)) search.toggle()
            }}
          >
            <Icon name={moving ? 'pause' : 'play'} />
          </button>
          <div className="segments">
            {FEATURED.map((id) => (
              <button key={id} type="button" aria-pressed={id === shown} onClick={() => pick(id)}>{id === 'greedy' ? 'Greedy' : getAlgorithm(id).name}</button>
            ))}
          </div>
          <p className="hero-score">
            {!finished || !result
              ? getAlgorithm(shown).blurb
              : result.outcome === 'found'
                ? `Explored ${result.expanded} cells. Its route costs ${formatCost(result.cost)}${result.cost > result.bestCost + 1e-6 ? `; the best costs ${formatCost(result.bestCost)}` : ', the best possible'}.`
                : 'No way through. Every route is blocked.'}
          </p>
          <p className="hero-hint">Drag on the map to put a ridge in the way.</p>
        </div>
      </section>

      <section className="intro">
        <h1>Watch an algorithm find its way</h1>
        <div>
          <p>Draw a map of ridges, swamps and water, then see how 18 pathfinding algorithms cross it. Step through a search, race two of them, or ask why it chose a cell.</p>
          <div className="intro-actions">
            <a className="btn primary" href="#/app">Open the map</a>
            <a className="btn" href="#/lessons">Take a lesson</a>
          </div>
        </div>
      </section>

      <section className="band">
        <h2>Five short lessons</h2>
        <ol className="lesson-list">
          {LESSONS.map((lesson) => (
            <li key={lesson.id}>
              <a href={`#/lessons/${lesson.id}`}><strong>{lesson.title}</strong><span>{lesson.summary}</span></a>
            </li>
          ))}
        </ol>
      </section>

      <section className="band">
        <h2>All 18 algorithms</h2>
        <div className="families">
          {families.map(({ name, items }) => (
            <div key={name}>
              <h3>{name}</h3>
              <dl>
                {items.map((a) => (
                  <div key={a.id}><dt>{a.name}</dt><dd>{a.blurb}</dd></div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </section>

      <section className="band more">
        <div>
          <h2>Compare them on 100 maps</h2>
          <p>The benchmark runs in your browser and shows which algorithms explore least, cost most and finish first.</p>
          <a className="btn" href="#/benchmark">Open the benchmark</a>
        </div>
        {HAS_SERVER ? (
          <div>
            <h2>Try today’s map</h2>
            <p>Everyone gets the same map each day. Draw your own route and see how close you come to the best one. It’s in the menu on the map page.</p>
            <a className="btn" href="#/app">Open the map</a>
          </div>
        ) : (
          <div>
            <h2>Send someone your map</h2>
            <p>Draw a map, pick an algorithm and copy the link. The whole map travels in the link, so there’s nothing to sign up for.</p>
            <a className="btn" href="#/app">Open the map</a>
          </div>
        )}
      </section>
    </Page>
  )
}
