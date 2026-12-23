import { astar, dijkstra, greedy, weightedAstar } from './algorithms/bestFirst'
import { bidirectional } from './algorithms/bidirectional'
import { idastar } from './algorithms/idastar'
import { jumpPoint } from './algorithms/jumpPoint'
import { beam, bfs, dfs } from './algorithms/simple'
import { theta } from './algorithms/theta'
import type { SearchFn } from './types'

export type AlgorithmId =
  | 'astar' | 'dijkstra' | 'bfs' | 'greedy' | 'dfs'
  | 'weighted' | 'bidirectional' | 'idastar' | 'beam'
  | 'jps' | 'theta'

export interface Conditions {
  uniform: boolean
  diagonal: boolean
  weight: number
}

export interface Guarantee {
  best: boolean
  text: string
}

export interface Algorithm {
  id: AlgorithmId
  name: string
  family: 'Classics' | 'A* variants' | 'Grid specialists'
  blurb: string
  pseudocode: string[]
  run: SearchFn
  guarantee(c: Conditions): Guarantee
  /** Only works when all passable ground costs the same. */
  needsUniform?: boolean
  /** Routes may cross the grid at any angle. */
  anyAngle?: boolean
  setting?: 'weight' | 'beam'
}

const ALWAYS: Guarantee = { best: true, text: 'Always finds the cheapest route' }
const NEVER: Guarantee = { best: false, text: 'May miss the cheapest route' }

const ranked = (pick: string, compare = 'if the new cost is lower:') => [
  'frontier ← { start }',
  'while the frontier has cells:',
  `  cell ← frontier cell with lowest ${pick}`,
  '  if cell is the goal: done',
  '  for each neighbour of cell:',
  `    ${compare}`,
  '      record cost, add to frontier',
]

export const ALGORITHMS: readonly Algorithm[] = [
  {
    id: 'astar',
    name: 'A*',
    family: 'Classics',
    blurb: 'Balances the cost so far with an estimate of what is left.',
    pseudocode: ranked('cost + estimate'),
    run: astar,
    guarantee: () => ALWAYS,
  },
  {
    id: 'dijkstra',
    name: 'Dijkstra',
    family: 'Classics',
    blurb: 'Spreads outwards evenly by cost, with no sense of direction.',
    pseudocode: ranked('cost'),
    run: dijkstra,
    guarantee: () => ALWAYS,
  },
  {
    id: 'bfs',
    name: 'Breadth-first',
    family: 'Classics',
    blurb: 'Explores in rings and ignores what the ground costs.',
    pseudocode: [
      'queue ← [ start ]',
      'while the queue has cells:',
      '  cell ← front of the queue',
      '  if cell is the goal: done',
      '  for each unseen neighbour:',
      '    add it to the back',
    ],
    run: bfs,
    guarantee: (c) =>
      c.uniform && !c.diagonal
        ? { best: true, text: 'Finds the cheapest route on this map' }
        : { best: false, text: 'Finds the fewest steps, not the lowest cost' },
  },
  {
    id: 'greedy',
    name: 'Greedy best-first',
    family: 'Classics',
    blurb: 'Rushes towards the goal and never looks at the bill.',
    pseudocode: ranked('estimate', 'if it has not been seen:'),
    run: greedy,
    guarantee: () => NEVER,
  },
  {
    id: 'dfs',
    name: 'Depth-first',
    family: 'Classics',
    blurb: 'Follows one trail to its end before trying another.',
    pseudocode: [
      'stack ← [ start ]',
      'while the stack has cells:',
      '  cell ← top of the stack',
      '  if cell is the goal: done',
      '  for each unexplored neighbour:',
      '    push it on top',
    ],
    run: dfs,
    guarantee: () => ({ best: false, text: 'Finds a route, often a terrible one' }),
  },
  {
    id: 'weighted',
    name: 'Weighted A*',
    family: 'A* variants',
    blurb: 'Trusts the estimate more, trading route quality for speed.',
    pseudocode: ranked('cost + weight × estimate'),
    run: weightedAstar,
    guarantee: (c) =>
      c.weight <= 1 ? ALWAYS : { best: false, text: `At most ${c.weight}× the cheapest route` },
    setting: 'weight',
  },
  {
    id: 'bidirectional',
    name: 'Bidirectional A*',
    family: 'A* variants',
    blurb: 'Searches from both ends and stops once no better meeting exists.',
    pseudocode: [
      'start one search at each end',
      'while a better meeting is possible:',
      '  cell ← best cell of the smaller side',
      '  for each neighbour of cell:',
      '    if cheaper: add to that side',
      '    if the sides met: keep best route',
    ],
    run: bidirectional,
    guarantee: () => ALWAYS,
  },
  {
    id: 'idastar',
    name: 'IDA*',
    family: 'A* variants',
    blurb: 'Dives deep under a cost limit, then raises the limit and starts over.',
    pseudocode: [
      'limit ← estimate from start',
      'repeat with a higher limit:',
      '  cell ← next cell, depth first',
      '  if cell is the goal: done',
      '  for each neighbour of cell:',
      '    if cost + estimate ≤ limit: go in',
    ],
    run: idastar,
    guarantee: () => ({ best: true, text: 'Cheapest route, if it finishes within the step limit' }),
  },
  {
    id: 'beam',
    name: 'Beam search',
    family: 'A* variants',
    blurb: 'Keeps only the most promising cells in each layer and forgets the rest.',
    pseudocode: [
      'layer ← [ start ]',
      'while the layer has cells:',
      '  for each cell in the layer:',
      '    if cell is the goal: done',
      '    collect its new neighbours',
      '  layer ← the best few collected',
    ],
    run: beam,
    guarantee: () => ({ best: false, text: 'May miss the route entirely' }),
    setting: 'beam',
  },
  {
    id: 'jps',
    name: 'Jump Point Search',
    family: 'Grid specialists',
    blurb: 'Leaps across open ground and stops only where a turn could matter.',
    pseudocode: [
      'frontier ← { start }',
      'while the frontier has cells:',
      '  cell ← lowest cost + estimate',
      '  if cell is the goal: done',
      '  for each useful direction:',
      '    slide until a turning point',
      '    if the new cost is lower:',
      '      add the turning point',
    ],
    run: jumpPoint,
    guarantee: () => ALWAYS,
    needsUniform: true,
  },
  {
    id: 'theta',
    name: 'Theta*',
    family: 'Grid specialists',
    blurb: 'Cuts straight across the grid whenever it has a clear line of sight.',
    pseudocode: [
      'frontier ← { start }',
      'while the frontier has cells:',
      '  cell ← lowest cost + estimate',
      '  if cell is the goal: done',
      '  for each neighbour of cell:',
      '    if parent can see it: skip cell',
      '    else: go through cell',
      '      add neighbour to frontier',
    ],
    run: theta,
    guarantee: () => ({ best: false, text: 'Close to the shortest any-angle route' }),
    needsUniform: true,
    anyAngle: true,
  },
]

export function getAlgorithm(id: AlgorithmId): Algorithm {
  return ALGORITHMS.find((a) => a.id === id) ?? ALGORITHMS[0]
}
