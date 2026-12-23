import { TOUR } from './tour'

interface Props {
  /** Null while offering the tutorial, otherwise the current step. */
  step: number | null
  done: boolean
  onStart(): void
  onNext(): void
  onBack(): void
  onClose(): void
}

export function Guide({ step, done, onStart, onNext, onBack, onClose }: Props) {
  if (step === null) {
    return (
      <section className="guide" aria-label="Tutorial">
        <div className="guide-text">
          <h2>New here?</h2>
          <p>Learn how it works in about a minute, by trying it.</p>
        </div>
        <div className="guide-actions">
          <button type="button" className="btn" onClick={onClose}>
            No thanks
          </button>
          <button type="button" className="btn primary" onClick={onStart}>
            Start tutorial
          </button>
        </div>
      </section>
    )
  }
  const { title, text, after, done: task } = TOUR[step]
  const last = step === TOUR.length - 1
  const waiting = !!task && !done
  return (
    <section className="guide" aria-label="Tutorial">
      <div className="guide-text" aria-live="polite">
        <h2>
          {title} <small>{step + 1} of {TOUR.length}</small>
        </h2>
        <p>{task && done ? after : text}</p>
      </div>
      <div className="guide-actions">
        {!last && (
          <button type="button" className="btn" onClick={onClose}>
            End
          </button>
        )}
        {step > 0 && (
          <button type="button" className="btn" onClick={onBack}>
            Back
          </button>
        )}
        <button type="button" className={waiting ? 'btn' : 'btn primary'} onClick={last ? onClose : onNext}>
          {last ? 'Finish' : waiting ? 'Skip step' : 'Next'}
        </button>
      </div>
    </section>
  )
}
