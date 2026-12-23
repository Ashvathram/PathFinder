import { GRASS, OPEN, SAND, SWAMP, TERRAIN, WALL, WATER } from '../core/map'

export type ToolId = 'ridge' | 'erase' | 'grass' | 'sand' | 'swamp' | 'water' | 'waypoint' | 'inspect'

export interface Tool {
  id: ToolId
  name: string
  hint: string
  terrain?: number
}

const ground = (id: ToolId, terrain: number): Tool => ({
  id,
  terrain,
  name: TERRAIN[terrain].name,
  hint: `Costs ${TERRAIN[terrain].cost} to enter`,
})

/** In shortcut order: the first tool is key 1. */
export const TOOLS: readonly Tool[] = [
  { id: 'ridge', name: 'Ridge', hint: 'Nothing gets through', terrain: WALL },
  { id: 'erase', name: 'Erase', hint: 'Back to open ground, cost 1', terrain: OPEN },
  ground('grass', GRASS),
  ground('sand', SAND),
  ground('swamp', SWAMP),
  ground('water', WATER),
  { id: 'waypoint', name: 'Waypoint', hint: 'A stop along the way' },
  { id: 'inspect', name: 'Inspect', hint: 'See what the search knows about a cell' },
]
