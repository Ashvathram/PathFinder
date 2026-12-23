import { GENERATORS, type GeneratorId } from '../core/generate'
import { Icon } from './icons'
import { Popover } from './Popover'

export type MapSize = 'small' | 'medium' | 'large'

interface Props {
  size: MapSize
  onSize(size: MapSize): void
  onGenerate(id: GeneratorId): void
  onClear(): void
  onFlatten(): void
}

export function MapMenu({ size, onSize, onGenerate, onClear, onFlatten }: Props) {
  return (
    <Popover
      className="map-menu"
      label="Map"
      tour="map"
      trigger={
        <>
          <Icon name="map" />
          <span className="wide-only">Map</span>
        </>
      }
    >
      {(close) => {
        const pick = (action: () => void) => () => {
          action()
          close()
        }
        return (
          <div className="algo-list">
            {GENERATORS.map((g) => (
              <button key={g.id} type="button" className="algo" onClick={pick(() => onGenerate(g.id))}>
                <strong>{g.name}</strong>
                <span>{g.blurb}</span>
              </button>
            ))}
            <h3>Cells</h3>
            <div className="segments">
              {(['small', 'medium', 'large'] as const).map((s) => (
                <button key={s} type="button" aria-pressed={s === size} onClick={pick(() => onSize(s))}>
                  {{ small: 'Fewer', medium: 'Standard', large: 'More' }[s]}
                </button>
              ))}
            </div>
            <div className="pair">
              <button type="button" className="btn" onClick={pick(onFlatten)}>
                Flatten terrain
              </button>
              <button type="button" className="btn" onClick={pick(onClear)}>
                Clear map
              </button>
            </div>
          </div>
        )
      }}
    </Popover>
  )
}
