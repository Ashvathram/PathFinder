import type { MapData } from '../core/map'
import { formatCost } from '../ui/format'
import { dstarAt } from './dstar'
import {
  CBS_MOVE, CBS_ROUND, DS_CHANGE, DS_EXPAND, DS_MOVE, DS_ROUTE, FLOW_FIELD_STEPS, FLOW_TICK,
  type DstarResult, type LabId, type LabResult, type LearnResult,
} from './types'

export interface Report {
  /** Active line of the pseudocode, or -1. */
  line: number
  stats: { name: string; value: string; note?: string }[]
  /** One sentence on what is happening right now. */
  say: string
}

const number = (n: number) => n.toLocaleString()

/** Where playback rests after an edit, so the effect of the edit is what you see. */
export function restingPoint(result: LabResult): number {
  if (result.outcome !== 'found') return result.length
  if (result.kind === 'flow') return FLOW_FIELD_STEPS
  if (result.kind === 'cbs') return result.rounds.length * CBS_ROUND
  return result.length
}

/** The step just after the last hand-drawn change has been planned around. */
export function afterDrawnChange(result: DstarResult): number {
  const index = result.changes.findLastIndex((c) => !c.surprise)
  const at = result.type.findIndex((type, i) => type === DS_CHANGE && result.value[i] === index)
  if (at < 0) return result.length
  let end = at + 1
  while (end < result.length && result.type[end] === DS_EXPAND) end++
  return Math.min(result.length, end + 1)
}

/** The step at which the traveller has just made this many moves and has a plan. */
export function momentOf(result: DstarResult, moves: number): number {
  let made = 0
  for (let i = 0; i < result.length; i++) {
    if (result.type[i] === DS_MOVE) made++
    if (made === moves && (moves > 0 || result.type[i] === DS_ROUTE)) return i + 1
  }
  return result.length
}

/** Rounds completed, and the picture of what had been learned by then. */
export function learnAt(result: LearnResult, position: number) {
  const done = Math.max(0, Math.min(result.rounds, Math.floor(position / result.pace)))
  const snapshots = Math.ceil(result.rounds / result.snapEvery) + ((result.rounds - 1) % result.snapEvery ? 1 : 0)
  const snapshot = done === 0 ? -1 : done === result.rounds ? snapshots - 1 : Math.floor((done - 1) / result.snapEvery)
  return { done, snapshot, progress: position / result.pace - done }
}

export function describe(id: LabId, result: LabResult, map: MapData, at: number): Report {
  const position = Math.max(0, at)
  const over = position >= result.length
  if (result.outcome === 'blocked' && (result.kind !== 'dstar' || over)) {
    return { line: -1, stats: [], say: 'No way through. Ridges cut the goal off.' }
  }
  switch (result.kind) {
    case 'dstar': {
      const now = dstarAt(result, map.start, position)
      const event = result.type[Math.max(0, Math.min(result.length, Math.floor(position)) - 1)]
      const past = result.repairs.slice(0, now.changes)
      const repaired = past.reduce((sum, r) => sum + r.repaired, 0)
      const fresh = past.reduce((sum, r) => sum + r.fresh, 0)
      const surprise = result.changes[now.changes - 1]?.surprise
      return {
        line: over ? -1 : event === DS_CHANGE ? 3 : event === DS_EXPAND ? (now.changes ? 4 : 0) : 2,
        stats: [
          { name: 'Moves made', value: number(now.moves) },
          { name: 'Map changes', value: number(now.changes) },
          { name: 'Cells repaired', value: number(repaired), note: 'After all changes' },
          { name: 'Starting over', value: number(fresh), note: 'What A* would explore' },
        ],
        say: over
          ? now.changes
            ? `Arrived. Repairs touched ${number(repaired)} cells; a new A* search each time would have explored ${number(fresh)}.`
            : 'Arrived, and the map never changed.'
          : now.planning
            ? now.changes
              ? `${surprise ? 'A ridge appeared' : 'You changed the map'}, so it repairs only the cells that matter.`
              : 'Searching back from the goal to the traveller.'
            : 'Travelling. Draw on the map to get in its way.',
      }
    }
    case 'flow': {
      const mapping = position < FLOW_FIELD_STEPS
      const tick = Math.min(result.ticks - 1, Math.max(0, Math.floor((position - FLOW_FIELD_STEPS) / FLOW_TICK)))
      const row = result.positions.subarray(tick * result.agents, (tick + 1) * result.agents)
      const arrived = over ? result.agents : row.filter((c) => c < 0 || c === map.goal).length
      return {
        line: over ? -1 : mapping ? (position < FLOW_FIELD_STEPS * 0.8 ? 0 : 1) : 3,
        stats: [
          { name: 'Arrived', value: number(arrived), note: `of ${result.agents}` },
          { name: 'Turns', value: number(mapping ? 0 : tick) },
          { name: 'Cells explored', value: number(result.explored), note: 'Once, for everyone' },
          { name: 'Separate searches', value: number(result.separate), note: 'If each used A*' },
        ],
        say: mapping
          ? 'One search from the goal gives every cell an arrow.'
          : over
            ? `All ${result.agents} arrived using a single search.`
            : 'Everyone follows the same arrows, and waits or steps aside when it gets crowded.',
      }
    }
    case 'cbs': {
      const planning = result.rounds.length * CBS_ROUND
      const at = Math.min(result.rounds.length - 1, Math.floor(position / CBS_ROUND))
      const round = result.rounds[at]
      const moving = position >= planning && result.outcome === 'found'
      const turn = Math.min(result.makespan, Math.max(0, Math.floor((position - planning) / CBS_MOVE)))
      const total = round.paths.reduce((sum, path) => sum + path.length - 1, 0)
      const examined = at === result.rounds.length - 1 ? result.examined : at + 1
      const clash = round.clash
      const lone = result.agents.length < 2
      return {
        line: moving || over ? -1 : clash ? (position % CBS_ROUND < CBS_ROUND / 2 ? 2 : 4) : 3,
        stats: [
          { name: 'Plans tried', value: number(examined) },
          { name: 'Team moves', value: number(total), note: total > result.selfish ? `${total - result.selfish} more to stay apart` : 'As if each were alone' },
          { name: 'Travellers', value: number(result.agents.length) },
          { name: 'Turn', value: moving ? number(turn) : '–', note: moving ? `of ${result.makespan}` : undefined },
        ],
        say:
          result.outcome === 'gave-up' && over
            ? `Stopped after ${number(result.examined)} plans. Try a smaller team or more open ground.`
            : lone
              ? 'There is only room for one traveller on this map.'
              : moving
                ? over
                  ? 'Everyone arrived without a collision.'
                  : 'Following the finished plan. Nobody shares a cell or swaps places.'
                : clash
                  ? `Plan ${number(examined)}: travellers ${clash.a + 1} and ${clash.b + 1} would collide on turn ${clash.time}.`
                  : `Plan ${number(examined)} has no collisions.`,
      }
    }
    case 'rrt': {
      const events = Math.min(result.length, Math.floor(position))
      const best = result.best.findLast((b) => b.at <= events)
      const improved = result.best.filter((b) => b.at <= events).length
      let points = 0
      for (let i = 0; i < events; i++) points = Math.max(points, result.node[i] + 1)
      const star = id === 'rrtstar'
      return {
        line: over ? -1 : star ? (result.node[events] !== undefined && result.node[events] < points ? 4 : 3) : 3,
        stats: [
          { name: 'Route length', value: best ? best.cost.toFixed(1) : '–', note: best && `${Math.round((best.cost / result.straight - 1) * 100)}% over a straight line` },
          { name: 'Points placed', value: number(points) },
          { name: 'Straight line', value: result.straight.toFixed(1), note: 'Ignoring ridges' },
          ...(star ? [{ name: 'Better routes', value: number(Math.max(0, improved - 1)), note: 'After the first' }] : []),
        ],
        say: best
          ? star
            ? over
              ? `Rewiring cut the route from ${result.best[0].cost.toFixed(1)} to ${best.cost.toFixed(1)}.`
              : 'It has a route. More points and rewiring keep making it shorter.'
            : 'It stops at the first route it finds, however crooked.'
          : over
            ? 'It ran out of samples before reaching the goal. Raise the limit or try another run.'
            : 'Branches reach into open space at random.',
      }
    }
    case 'learn': {
      const { done } = learnAt(result, position)
      const last = done ? result.costs[done - 1] : NaN
      const best = Math.min(Infinity, ...result.costs.subarray(0, done))
      const ants = id === 'ants'
      const excess = Math.round((result.cost / result.optimal - 1) * 100)
      return {
        line: over ? -1 : ants ? 1 : 3,
        stats: [
          { name: 'Round', value: number(Math.min(result.rounds, done + (over ? 0 : 1))), note: `of ${result.rounds}` },
          { name: 'Last round', value: Number.isNaN(last) ? '–' : last === Infinity ? 'Lost' : formatCost(last), note: ants ? 'Best ant’s cost' : 'Cost to reach the goal' },
          { name: 'Best so far', value: best === Infinity ? '–' : formatCost(best) },
          { name: 'Best possible', value: formatCost(result.optimal), note: 'From Dijkstra' },
        ],
        say: over
          ? result.outcome === 'found'
            ? `${ants ? 'The best route found' : 'The route it learned'} costs ${formatCost(result.cost)}, ${excess > 0 ? `${excess}% over the best possible` : 'the best possible'}.`
            : 'It has not learned a complete route yet. Give it more practice.'
          : ants
            ? 'Each round, better routes gather more scent and draw more ants.'
            : 'Each round it learns a little more about which moves are worth making.',
      }
    }
  }
}

/** What the mode knows about one cell, for the inspector. */
export function labFacts(id: LabId, result: LabResult, map: MapData, position: number, cell: number): [string, string][] {
  if (result.kind === 'flow') {
    const cost = result.field[cell]
    return cost < Infinity ? [['Cost to the goal', formatCost(cost)]] : []
  }
  if (result.kind === 'learn') {
    const { snapshot } = learnAt(result, position)
    const value = snapshot < 0 ? -1 : result.snapshots[snapshot * map.terrain.length + cell]
    if (value === undefined) return []
    return [[id === 'ants' ? 'Scent' : 'Learned value', value < 0 ? 'Never visited' : `${Math.round(value * 100)}%`]]
  }
  return []
}
