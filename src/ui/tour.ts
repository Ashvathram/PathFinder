import { createMap, WALL, WATER, type MapData } from '../core/map'

export interface TourState {
  map: MapData
  race: boolean
  finished: boolean
  /** How many times Run has been pressed. */
  runs: number
}

export interface TourStep {
  title: string
  text: string
  /** Names the control to highlight, matching its data-tour attribute. */
  target?: string
  /** For steps with something to try: whether it has been done since the step began. */
  done?(now: TourState, before: TourState): boolean
  /** Shown once it has been done. */
  after?: string
}

const count = (map: MapData, kind: number) => map.terrain.reduce((n, t) => n + (t === kind ? 1 : 0), 0)

export const TOUR: readonly TourStep[] = [
  {
    title: 'Find a way across',
    text: 'The pin with an arrow is the start. The target is the goal. An algorithm has to find a route between them.',
  },
  {
    title: 'Press Run',
    text: 'Watch the search spread out from the start.',
    target: 'run',
    done: (now, before) => now.runs > before.runs && now.finished,
    after: 'It found the goal, then drew the route.',
  },
  {
    title: 'What the colours mean',
    text: 'Shaded cells were explored, and the shade shows how early or late. Dots are cells it was going to try next. The thick line is the route it chose. This key is always here.',
    target: 'key',
  },
  {
    title: 'Block the route',
    text: 'With Ridge selected, drag across the line on the map to build a wall.',
    target: 'ridge',
    done: (now, before) => count(now.map, WALL) > count(before.map, WALL),
    after: 'Nothing crosses a ridge, so the route updates as you draw.',
  },
  {
    title: 'Slow it down instead',
    text: 'Pick Water and paint over the route. Water can be crossed, but each cell costs 8 instead of 1.',
    target: 'water',
    done: (now, before) => count(now.map, WATER) > count(before.map, WATER),
    after: 'The search only crosses water when going around would cost more.',
  },
  {
    title: 'Move the goal',
    text: 'Drag the target somewhere else on the map. The start moves the same way.',
    done: (now, before) => now.map.goal !== before.map.goal,
    after: 'You can move either pin at any time.',
  },
  {
    title: 'Race two algorithms',
    text: 'Press Race to run a second one on the same map.',
    target: 'race',
    done: (now, before) => now.race && !before.race,
    after: 'A* aims for the goal, while Dijkstra spreads out evenly. Compare how much each one shades.',
  },
  {
    title: "That's it",
    text: 'Open Map for mazes and terrain, or click an algorithm\u2019s name to swap it. Details shows the scores and explains each step.',
    target: 'map',
  },
]

/** Open ground with one ridge in the way, so each step has an obvious effect. */
export function tourMap(shape: MapData): MapData {
  const map = createMap(shape.w, shape.h)
  const tall = map.h > map.w
  const across = Math.floor((tall ? map.w : map.h) / 2)
  const along = Math.floor((tall ? map.h : map.w) / 2)
  const reach = Math.max(1, Math.floor(across * 0.45))
  for (let i = across - reach; i <= across + reach; i++) {
    map.terrain[tall ? along * map.w + i : i * map.w + along] = WALL
  }
  return map
}
