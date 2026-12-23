import { generate } from '../core/generate'
import { createMap, GRASS, OPEN, SWAMP, WALL, WATER, type MapData } from '../core/map'
import type { AlgorithmId } from '../engine/registry'
import type { Options, RunResult } from '../engine/run'
import type { ToolId } from '../ui/tools'

export interface Step {
  title: string
  text: string
  map(): MapData
  algorithms: AlgorithmId[]
  options?: Partial<Options>
  /** Shown once the search has finished. */
  after?(results: RunResult[]): string
  /** A guess to make before anything plays. */
  ask?: { question: string; choices: string[]; answer: number }
  /** Something to do on the map, noticed when it happens. */
  task?: { tool: ToolId | 'weight'; done(results: RunResult[], map: MapData): boolean; praise(results: RunResult[]): string }
}

export interface Lesson {
  id: string
  title: string
  summary: string
  steps: Step[]
}

const GROUND: Record<string, number> = { '.': OPEN, S: OPEN, G: OPEN, '#': WALL, '~': WATER, s: SWAMP, g: GRASS }

/** A map drawn with letters: S start, G goal, # ridge, ~ water, s swamp, g grass. */
export function sketch(...rows: string[]): MapData {
  const cells = rows.join('')
  return {
    w: rows[0].length,
    h: rows.length,
    terrain: Uint8Array.from(cells, (c) => GROUND[c]),
    start: cells.indexOf('S'),
    goal: cells.indexOf('G'),
    waypoints: [],
  }
}

const open = () => sketch(
  '.....................',
  '.....................',
  '.....................',
  '.....................',
  '.....................',
  '..S...............G..',
  '.....................',
  '.....................',
  '.....................',
  '.....................',
  '.....................',
)
const ridges = () => sketch(
  '.....................',
  '......#..............',
  '......#......#.......',
  '......#......#.......',
  '......#......#.......',
  '..S...#......#....G..',
  '......#......#.......',
  '.............#.......',
  '.............#.......',
  '.............#.......',
  '.....................',
)
const lake = () => sketch(
  '.....................',
  '.....................',
  '.........~~~.........',
  '........~~~~~........',
  '........~~~~~~.......',
  '..S.....~~~~~~....G..',
  '........~~~~~~.......',
  '........~~~~~........',
  '.........~~~.........',
  '.....................',
  '.....................',
)
const swamp = () => sketch(
  '.....................',
  '.......sssss.........',
  '......sssssss........',
  '......ssssssss.......',
  '......ssssssss.......',
  '..S...ssssssss....G..',
  '......ssssssss.......',
  '......sssssss........',
  '.......sssss.........',
  '.....................',
  '.....................',
)
// Lopsided on purpose: Greedy copes with a tidy cup.
const cup = () => sketch(
  '.....#######.........',
  '...........#.........',
  '...........#.........',
  '...........#.........',
  '...........#.........',
  '..S........#......G..',
  '...........#.........',
  '...........#.........',
  '...........#.........',
  '.....#######.........',
  '.....................',
)
const hills = () => generate(createMap(31, 17), 'terrain', 8)

const n = (value: number) => Math.round(value).toLocaleString('en')

export const LESSONS: readonly Lesson[] = [
  {
    id: 'spreading',
    title: 'How a search spreads',
    summary: 'Two simple searches, and why the order they explore in matters.',
    steps: [
      {
        title: 'One step at a time',
        text: 'Breadth-first search checks every cell one step from the start, then every cell two steps away, and so on. Watch the shading grow in even rings.',
        map: open,
        algorithms: ['bfs'],
        after: ([r]) => `It reached the goal in ${n(r.cost)} steps. No shorter route can exist, because it had already checked everything closer. The price was exploring ${n(r.expanded)} cells.`,
      },
      {
        title: 'Rings or trails',
        text: 'Depth-first search does the opposite. It follows one trail as far as it goes, and only then tries another.',
        map: ridges,
        algorithms: ['bfs', 'dfs'],
        ask: { question: 'Which one finds the shorter route?', choices: ['Breadth-first', 'Depth-first', 'They tie'], answer: 0 },
        after: ([b, d]) => `Breadth-first needs ${n(b.cost)} steps and depth-first takes ${n(d.cost)}. Depth-first keeps the first route it stumbles on, however long.`,
      },
      {
        title: 'Your turn',
        text: 'Draw ridges until the breadth-first route takes at least 24 steps. It takes 16 now.',
        map: open,
        algorithms: ['bfs'],
        task: {
          tool: 'ridge',
          done: ([r]) => r.outcome === 'found' && r.cost >= 24,
          praise: ([r]) => `Now it takes ${n(r.cost)} steps, and that’s still the shortest way around your ridges.`,
        },
      },
    ],
  },
  {
    id: 'costs',
    title: 'When ground has a price',
    summary: 'The fewest steps and the cheapest route are not the same thing.',
    steps: [
      {
        title: 'Counting cost',
        text: 'Open ground costs 1 to enter and water costs 8. Dijkstra’s algorithm always continues from the cell that has been cheapest to reach so far.',
        map: lake,
        algorithms: ['dijkstra'],
        after: ([r]) => `The route goes around the lake and costs ${n(r.cost)}. See how the shading reached the water late, because getting there was expensive.`,
      },
      {
        title: 'Steps or cost',
        text: 'Breadth-first search counts steps and ignores the price of the ground. Here a swamp, at 5 per cell, sits in the way.',
        map: swamp,
        algorithms: ['bfs', 'dijkstra'],
        ask: { question: 'What will breadth-first do?', choices: ['Go around the swamp', 'Walk straight through', 'Give up'], answer: 1 },
        after: ([b, d]) => `Breadth-first walks straight through and pays ${n(b.cost)}. Dijkstra takes more steps, but its route costs only ${n(d.cost)}.`,
      },
      {
        title: 'Your turn',
        text: 'Paint water until Dijkstra decides that getting wet is worth it.',
        map: open,
        algorithms: ['dijkstra'],
        task: {
          tool: 'water',
          done: ([r], map) => r.outcome === 'found' && r.path.some((c) => map.terrain[c] === WATER),
          praise: ([r]) => `It crossed, because every way around costs at least as much. This route costs ${n(r.cost)}.`,
        },
      },
    ],
  },
  {
    id: 'astar',
    title: 'Why A* beats Dijkstra',
    summary: 'A good guess about the distance left saves most of the work.',
    steps: [
      {
        title: 'A sense of direction',
        text: 'A* adds one idea to Dijkstra. For each cell it takes the cost so far and adds an estimate of what is left, then tries the lowest total first.',
        map: ridges,
        algorithms: ['astar'],
        after: ([r]) => `It explored ${n(r.expanded)} cells, mostly on the goal’s side of the start. Cells that lead away have a higher total, so they wait.`,
      },
      {
        title: 'Side by side',
        text: 'Both of these always find a cheapest route.',
        map: lake,
        algorithms: ['astar', 'dijkstra'],
        ask: { question: 'Which explores fewer cells?', choices: ['A*', 'Dijkstra', 'About the same'], answer: 0 },
        after: ([a, d]) => `Both routes cost ${n(a.cost)}. A* explored ${n(a.expanded)} cells and Dijkstra explored ${n(d.expanded)}. The estimate never exceeds the true cost, so A* can skip cells without missing a better route.`,
      },
      {
        title: 'Your turn',
        text: 'The estimate assumes a clear run to the goal. Draw ridges that make it so wrong that A* has to explore 120 cells.',
        map: open,
        algorithms: ['astar', 'dijkstra'],
        task: {
          tool: 'ridge',
          done: ([a]) => a.outcome === 'found' && a.expanded >= 120,
          praise: ([a, d]) => `A* explored ${n(a.expanded)} cells against Dijkstra’s ${n(d.expanded)}. The more a map misleads the estimate, the more A* behaves like Dijkstra.`,
        },
      },
    ],
  },
  {
    id: 'greedy',
    title: 'When Greedy gets it wrong',
    summary: 'Rushing straight for the goal is quick, until something is in the way.',
    steps: [
      {
        title: 'Straight for the goal',
        text: 'Greedy best-first search keeps only the estimate. It always tries the cell that looks closest to the goal, and never asks what the route has cost.',
        map: open,
        algorithms: ['greedy'],
        after: ([r]) => `On open ground that’s hard to beat. It explored only ${n(r.expanded)} cells and found the best route.`,
      },
      {
        title: 'Into the trap',
        text: 'This ridge is shaped like a cup, with its open side facing the start.',
        map: cup,
        algorithms: ['greedy', 'astar'],
        ask: { question: 'Whose route will be cheaper?', choices: ['Greedy’s', 'A*’s', 'They tie'], answer: 1 },
        after: ([g, a]) => `Greedy’s route costs ${n(g.cost)} and A*’s costs ${n(a.cost)}. Greedy went into the cup because it looked close, and its route still carries the detour.`,
      },
      {
        title: 'Your turn',
        text: 'Build a trap of your own. Make Greedy’s route cost at least 4 more than A*’s.',
        map: open,
        algorithms: ['greedy', 'astar'],
        task: {
          tool: 'ridge',
          done: ([g, a]) => g.outcome === 'found' && a.outcome === 'found' && g.cost >= a.cost + 4,
          praise: ([g, a]) => `Greedy pays ${n(g.cost)} where ${n(a.cost)} would do. That’s the risk of never looking at the bill.`,
        },
      },
    ],
  },
  {
    id: 'weight',
    title: 'Trading quality for speed',
    summary: 'Sometimes a slightly worse route, found sooner, is the right choice.',
    steps: [
      {
        title: 'Trust the estimate more',
        text: 'Weighted A* multiplies the estimate before adding it. That pulls the search towards the goal, somewhere between A* and Greedy.',
        map: hills,
        algorithms: ['weighted'],
        options: { weight: 2 },
        after: ([r]) => `With a weight of 2 it explored ${n(r.expanded)} cells. Its route costs ${n(r.cost)}, and the best possible is ${n(r.bestCost)}.`,
      },
      {
        title: 'How bad can it get?',
        text: 'Here is weighted A* with a weight of 3, next to plain A*.',
        map: hills,
        algorithms: ['weighted', 'astar'],
        options: { weight: 3 },
        ask: { question: 'What does a weight of 3 promise?', choices: ['Always the best route', 'At most 3 times the best cost', 'Nothing at all'], answer: 1 },
        after: ([w, a]) => `The route can never cost more than 3 times the best. In practice it’s usually much closer: ${n(w.cost)} against ${n(a.cost)} here, after exploring ${n(w.expanded)} cells instead of ${n(a.expanded)}.`,
      },
      {
        title: 'Your turn',
        text: 'Raise the weight from 1 until the route stops being the cheapest one.',
        map: hills,
        algorithms: ['weighted', 'astar'],
        options: { weight: 1 },
        task: {
          tool: 'weight',
          done: ([w]) => w.outcome === 'found' && w.cost > w.bestCost + 0.01,
          praise: ([w, a]) => `Now it pays ${n(w.cost)} instead of ${n(a.cost)}, but explores ${n(w.expanded)} cells instead of ${n(a.expanded)}. Games and robots often accept that trade.`,
        },
      },
    ],
  },
]
