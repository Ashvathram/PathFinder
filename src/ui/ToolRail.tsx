import { memo } from 'react'
import { TERRAIN, WALL } from '../core/map'
import { Icon } from './icons'
import { TOOLS, type ToolId } from './tools'

export const ToolRail = memo(function ToolRail({ tool, onTool }: { tool: ToolId; onTool(tool: ToolId): void }) {
  return (
    <div className="rail" role="toolbar" aria-label="Drawing tools">
      {TOOLS.map(({ id, name, hint, terrain }, i) => (
        <button
          key={id}
          type="button"
          className="tool"
          data-tour={id}
          aria-pressed={tool === id}
          title={`${hint} (${i + 1})`}
          onClick={() => onTool(id)}
        >
          {id === 'erase' || id === 'waypoint' || id === 'inspect' ? (
            <Icon name={id} size={22} />
          ) : (
            <span className={`swatch ${id}`}>{terrain !== undefined && terrain !== WALL && TERRAIN[terrain].cost}</span>
          )}
          <span>{name}</span>
        </button>
      ))}
    </div>
  )
})
