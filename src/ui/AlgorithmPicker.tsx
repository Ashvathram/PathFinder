import { useState } from 'react'
import { ALGORITHMS, getAlgorithm, type Algorithm, type AlgorithmId, type Conditions } from '../engine/registry'
import { getLab, LABS } from '../labs/catalogue'
import type { LabId } from '../labs/types'
import { Icon } from './icons'
import { Popover } from './Popover'

interface Props {
  label: string
  value: AlgorithmId
  conditions: Conditions
  onChange(id: AlgorithmId): void
  /** Offered only where a specialist mode can be shown. */
  lab?: LabId | null
  onLab?(id: LabId): void
}

const FAMILIES = ['A* variants', 'Grid specialists'] as const
const LAB_FAMILIES = ['Changing maps and crowds', 'Robotics', 'Learning'] as const

export function AlgorithmPicker({ label, value, conditions, onChange, lab, onLab }: Props) {
  const current = lab ? getLab(lab) : getAlgorithm(value)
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
          aria-pressed={!lab && a.id === value}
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
            <>
              {FAMILIES.map((family) => (
                <section key={family}>
                  <h3>{family}</h3>
                  {list(family, close)}
                </section>
              ))}
              {onLab && LAB_FAMILIES.map((family) => (
                <section key={family}>
                  <h3>{family}</h3>
                  {LABS.filter((l) => l.family === family).map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      className="algo"
                      aria-pressed={l.id === lab}
                      onClick={() => {
                        onLab(l.id)
                        close()
                      }}
                    >
                      <strong>{l.name}</strong>
                      <span>{l.blurb}</span>
                      <small className={l.promise.best ? 'good' : ''}>{l.promise.text}</small>
                    </button>
                  ))}
                </section>
              ))}
            </>
          ) : (
            <button type="button" className="btn wide" onClick={() => setMore(true)}>
              Explore {ALGORITHMS.length - 5 + (onLab ? LABS.length : 0)} more
            </button>
          )}
        </div>
      )}
    </Popover>
  )
}
