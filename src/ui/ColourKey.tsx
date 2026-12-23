import type { AlgorithmId } from '../engine/registry'
import type { LabId } from '../labs/types'
import { PALETTES, type Theme } from '../render/palette'
import { gradient } from './gradient'
import { LabKey } from './LabKey'
import { TOOLS, type ToolId } from './tools'

export function ColourKey({ theme, algorithms, lab, tool }: { theme: Theme; algorithms: AlgorithmId[]; lab: LabId | null; tool: ToolId }) {
  const palette = PALETTES[theme]
  const { name, hint } = TOOLS.find((t) => t.id === tool)!
  return (
    <div className="key" data-tour="key">
      {lab ? <LabKey id={lab} theme={theme} /> : <>
      <span>
        Explored first <i className="key-ramp" style={{ background: gradient(palette.ink[0]) }} /> last
      </span>
      {algorithms.includes('bidirectional') && (
        <span>
          <i className="key-ramp" style={{ background: gradient(palette.ink[1]) }} /> From the goal
        </span>
      )}
      <span>
        <i className="key-dot" style={{ background: palette.frontier[0] }} /> Up next
      </span>
      {algorithms.includes('jps') && (
        <span>
          <i className="key-ramp" style={{ background: palette.scan }} /> Jumped over
        </span>
      )}
      <span>
        <i className="key-route" style={{ background: palette.route }} /> Route
      </span>
      </>}
      <span className="key-tool">
        <b>{name}:</b> {hint.charAt(0).toLowerCase() + hint.slice(1)}
      </span>
    </div>
  )
}
