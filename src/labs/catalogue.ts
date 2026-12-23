import type { LabId, LabOptions } from './types'

type Slider = {
  key: Exclude<keyof LabOptions, 'diagonal' | 'seed' | 'surprises'>
  label: string
  min: number
  max: number
  step: number
  show(value: number): string
}

export interface Lab {
  id: LabId
  name: string
  family: 'Changing maps and crowds' | 'Robotics' | 'Learning'
  blurb: string
  promise: { best: boolean; text: string }
  pseudocode: string[]
  /** What this mode leaves out, so nobody wonders why sand had no effect. */
  note?: string
  sliders: Slider[]
  diagonal: boolean
  /** Whether a different seed gives a different run. */
  random: boolean
}

const count = (unit: string) => (n: number) => `${n.toLocaleString()} ${unit}`
const percent = (n: number) => `${Math.round(n * 100)}%`
const SAMPLES: Slider = { key: 'samples', label: 'Sample limit', min: 500, max: 4000, step: 250, show: count('points') }
const FLAT = 'Ridges block the way, but other ground makes no difference here.'

export const LABS: readonly Lab[] = [
  {
    id: 'dstar',
    name: 'D* Lite',
    family: 'Changing maps and crowds',
    blurb: 'Repairs its route when the map changes on the way.',
    promise: { best: true, text: 'Cheapest route on the map so far' },
    pseudocode: [
      'search back from the goal',
      'until the traveller arrives:',
      '  take the cheapest next step',
      '  if the map has changed:',
      '    repair the affected cells',
    ],
    note: 'Draw while it travels, and it repairs its route from where it stands.',
    sliders: [],
    diagonal: true,
    random: true,
  },
  {
    id: 'flow',
    name: 'Flow field',
    family: 'Changing maps and crowds',
    blurb: 'Searches once, then guides a whole crowd to one goal.',
    promise: { best: true, text: 'Every arrow follows a cheapest route' },
    pseudocode: [
      'spread out from the goal by cost',
      'point each cell the best way',
      'each turn, for every traveller:',
      '  follow the arrow if free',
      '  else step nearer the goal',
      '  else wait',
    ],
    sliders: [{ key: 'crowd', label: 'Crowd', min: 10, max: 200, step: 10, show: count('travellers') }],
    diagonal: true,
    random: true,
  },
  {
    id: 'cbs',
    name: 'Conflict-Based Search',
    family: 'Changing maps and crowds',
    blurb: 'Plans for a whole team so that nobody collides.',
    promise: { best: true, text: 'Fewest moves for the team, if it finishes' },
    pseudocode: [
      'plan each traveller alone',
      'repeat with the cheapest plan:',
      '  find the first collision',
      '  if there is none: done',
      '  try one giving way',
      '  try the other giving way',
    ],
    note: FLAT,
    sliders: [{ key: 'team', label: 'Team', min: 2, max: 6, step: 1, show: count('travellers') }],
    diagonal: false,
    random: true,
  },
  {
    id: 'rrt',
    name: 'RRT',
    family: 'Robotics',
    blurb: 'Grows a random tree through open space, ignoring the grid.',
    promise: { best: false, text: 'Finds a route, rarely a short one' },
    pseudocode: [
      'until the goal is in reach:',
      '  pick a random point',
      '  find the nearest branch',
      '  grow a little towards it',
    ],
    note: FLAT,
    sliders: [SAMPLES],
    diagonal: false,
    random: true,
  },
  {
    id: 'rrtstar',
    name: 'RRT*',
    family: 'Robotics',
    blurb: 'Keeps rewiring its tree, so the route gets shorter and shorter.',
    promise: { best: false, text: 'Closes in on the shortest route over time' },
    pseudocode: [
      'repeat for every sample:',
      '  pick a random point',
      '  grow a little towards it',
      '  join the cheapest branch nearby',
      '  rewire what it can shorten',
    ],
    note: FLAT,
    sliders: [SAMPLES],
    diagonal: false,
    random: true,
  },
  {
    id: 'qlearning',
    name: 'Q-learning',
    family: 'Learning',
    blurb: 'Knows nothing at first and learns the way by trial and error.',
    promise: { best: false, text: 'Gets closer to the best with practice' },
    pseudocode: [
      'repeat for every round:',
      '  start again from the beginning',
      '  until the goal is reached:',
      '    take the best known move,',
      '      or sometimes a random one',
      '    update what that move is worth',
    ],
    sliders: [
      { key: 'episodes', label: 'Practice', min: 50, max: 500, step: 50, show: count('rounds') },
      { key: 'rate', label: 'Learning rate', min: 0.1, max: 1, step: 0.1, show: percent },
      { key: 'curiosity', label: 'Random moves at first', min: 0, max: 0.5, step: 0.05, show: percent },
    ],
    diagonal: true,
    random: true,
  },
  {
    id: 'ants',
    name: 'Ant colony',
    family: 'Learning',
    blurb: 'Ants leave scent on good routes, and others follow it.',
    promise: { best: false, text: 'Often close to the best route' },
    pseudocode: [
      'repeat for every round:',
      '  each ant walks to the goal,',
      '    drawn by scent and direction',
      '  some of the old scent fades',
      '  the best routes get new scent',
    ],
    sliders: [
      { key: 'ants', label: 'Colony', min: 5, max: 50, step: 5, show: count('ants') },
      { key: 'evaporation', label: 'Scent lost each round', min: 0.05, max: 0.5, step: 0.05, show: percent },
    ],
    diagonal: true,
    random: true,
  },
]

export const getLab = (id: LabId): Lab => LABS.find((lab) => lab.id === id)!
