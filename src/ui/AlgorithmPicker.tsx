import { useState } from 'react'
import { ALGORITHMS, getAlgorithm, type Algorithm, type AlgorithmId, type Conditions } from '../engine/registry'
import { Icon } from './icons'
import { Popover } from './Popover'

interface Props {
  label: string
  value: AlgorithmId
  conditions: Conditions
  onChange(id: AlgorithmId): void
}

const FAMILIES = ['A* variants', 'Grid specialists'] as const

export function AlgorithmPicker({ label, value, conditions, onChange }: Props) {
  const current = getAlgorithm(value)
  const [more, setMore] = useState(current.family !== 'Classics')

  const list = (family: Algorithm['family'], close: () => void) =>
    ALGORITHMS.filter((a) => a.family === family).map((a) => {
      const blocked = a.needsUniform && !conditions.uniform
      const { best, text } = a.guarantee(conditions)
      return (
        <button
          key={a.id}
          type="button"
          className="algo"
          aria-pressed={a.id === value}
          onClick={() => {
            onChange(a.id)
            close()
          }}
        >
          <strong>{a.name}</strong>
          <span>{a.blurb}</span>
          <small className={blocked ? 'warn' : best ? 'good' : ''}>
            {blocked ? 'Needs equal-cost ground' : text}
          </small>
        </button>
      )
    })

  return (
    <Popover
      className="picker"
      label={`${label}: ${current.name}`}
      trigger={
        <>
          <span className="picker-name">{current.name}</span>
          <Icon name="chevron" size={16} />
        </>
      }
    >
      {(close) => (
        <div className="algo-list">
          {list('Classics', close)}
          {more ? (
            FAMILIES.map((family) => (
              <section key={family}>
                <h3>{family}</h3>
                {list(family, close)}
              </section>
            ))
          ) : (
            <button type="button" className="btn wide" onClick={() => setMore(true)}>
              Explore 6 more
            </button>
          )}
        </div>
      )}
    </Popover>
  )
}
