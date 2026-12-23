import { TERRAIN, WALL, type MapData } from '../core/map'
import { labFacts } from '../labs/describe'
import type { LabId, LabResult } from '../labs/types'

export interface LabScene {
  id: LabId
  result: LabResult
  position: number
}

export function LabFacts({ map, cell, scene }: { map: MapData; cell: number; scene: LabScene }) {
  const { name, cost } = TERRAIN[map.terrain[cell]]
  const wall = map.terrain[cell] === WALL
  return (
    <>
      <p>
        <strong>{name}</strong>
        {!wall && `, costs ${cost} to enter`}
      </p>
      {!wall && (
        <dl className="facts">
          {labFacts(scene.id, scene.result, map, scene.position, cell).map(([term, value]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  )
}
