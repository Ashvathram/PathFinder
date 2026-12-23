import { TERRAIN, WALL, type MapData } from '../core/map'
import { EXPLORED, FRONTIER, SCANNED, UNSEEN, type Playhead } from '../engine/trace'
import { formatCost } from './format'

const STATUS = {
  [UNSEEN]: 'Not reached yet',
  [SCANNED]: 'Passed over during a jump',
  [FRONTIER]: 'On the frontier, waiting its turn',
  [EXPLORED]: 'Explored',
}

export function CellFacts({ map, cell, playhead }: { map: MapData; cell: number; playhead: Playhead }) {
  const terrain = map.terrain[cell]
  const status = playhead.status[cell] as keyof typeof STATUS
  const known = status === FRONTIER || status === EXPLORED
  const parent = playhead.parent[cell]
  const { cost, name } = TERRAIN[terrain]
  return (
    <>
      <p>
        <strong>{name}</strong>
        {terrain !== WALL && `, costs ${cost} to enter`}
      </p>
      {terrain !== WALL && <p>{STATUS[status]}{status === EXPLORED && `, number ${playhead.order[cell].toLocaleString()}`}</p>}
      {known && (
        <dl className="facts">
          <dt>Cost so far</dt>
          <dd>{formatCost(playhead.g[cell])}</dd>
          <dt>Estimate left</dt>
          <dd>{formatCost(playhead.h[cell])}</dd>
          <dt>Reached from</dt>
          <dd>
            {parent < 0 ? (playhead.side[cell] ? 'the goal' : 'the start') : `column ${(parent % map.w) + 1}, row ${Math.floor(parent / map.w) + 1}`}
          </dd>
        </dl>
      )}
    </>
  )
}
