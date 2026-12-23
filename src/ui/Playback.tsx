import { SPEEDS } from '../core/storage'
import { Icon } from './icons'

interface Props {
  position: number
  total: number
  playing: boolean
  speed: number
  onPlay(): void
  onSeek(position: number): void
  onStep(by: number): void
  onSpeed(speed: number): void
}

export function Playback({ position, total, playing, speed, onPlay, onSeek, onStep, onSpeed }: Props) {
  const ready = total > 0
  return (
    <div className="playback" role="group" aria-label="Playback">
      <button type="button" className="icon-btn" aria-label="Back to the start" title="Back to the start" disabled={!ready} onClick={() => onSeek(0)}>
        <Icon name="restart" />
      </button>
      <button type="button" className="icon-btn" aria-label="Step back" title="Step back (←)" disabled={!ready} onClick={() => onStep(-1)}>
        <Icon name="back" />
      </button>
      <button type="button" className="icon-btn strong" aria-label={playing ? 'Pause' : 'Play'} title={`${playing ? 'Pause' : 'Play'} (Space)`} onClick={onPlay}>
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
      <button type="button" className="icon-btn" aria-label="Step forward" title="Step forward (→)" disabled={!ready} onClick={() => onStep(1)}>
        <Icon name="forward" />
      </button>
      <input
        id="scrub"
        type="range"
        aria-label="Position in the search"
        min={0}
        max={Math.max(1, total)}
        value={Math.floor(position)}
        disabled={!ready}
        onChange={(e) => onSeek(+e.target.value)}
      />
      <button
        type="button"
        className="btn speed"
        aria-label={`Speed ${speed}×. Change speed`}
        title="Change speed"
        onClick={() => onSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
      >
        {speed}×
      </button>
    </div>
  )
}
