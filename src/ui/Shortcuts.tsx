import { useEffect, useRef } from 'react'
import { Icon } from './icons'
import { TOOLS } from './tools'

const KEYS: [string, string][] = [
  ['Space', 'Run, pause or resume'],
  ['← →', 'Step back or forward (hold Shift for 25 steps)'],
  ['Enter', 'Run from the beginning'],
  ['Ctrl Z', 'Undo'],
  ['Ctrl Shift Z', 'Redo'],
  ['G', 'New random terrain'],
  ['V', 'Race a second algorithm'],
  ['T', 'Light or dark'],
  ['0', 'Reset zoom'],
]

const BOARD: [string, string][] = [
  ['Tab', 'Move to the map'],
  ['Arrow keys', 'Move the cursor'],
  ['Space', 'Use the tool, or pick up and drop a pin'],
  ['Shift + arrows', 'Draw while moving'],
  ['Escape', 'Leave the map'],
]

const MOUSE: [string, string][] = [
  ['Drag', 'Draw with the current tool'],
  ['Drag a pin', 'Move the start, goal or a waypoint'],
  ['Right-drag', 'Erase'],
  ['Scroll or pinch', 'Zoom'],
  ['Shift-drag', 'Move around when zoomed in'],
]

export function Shortcuts({ onClose, onTutorial }: { onClose(): void; onTutorial(): void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const table = (rows: [string, string][]) => (
    <dl className="keys">
      {rows.map(([key, what]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{what}</dd>
        </div>
      ))}
    </dl>
  )
  return (
    <dialog ref={dialog} onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current.close()}>
      <div className="dialog-body">
        <div className="heading">
          <h2>Controls</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        <button type="button" className="btn primary wide" onClick={onTutorial}>
          Start the tutorial
        </button>
        <h3>On the map</h3>
        {table(MOUSE)}
        <h3>Keyboard</h3>
        {table([...KEYS, [`1 – ${TOOLS.length}`, `Pick a tool, from ${TOOLS[0].name} to ${TOOLS[TOOLS.length - 1].name}`]])}
        <h3>Drawing without a mouse</h3>
        {table(BOARD)}
      </div>
    </dialog>
  )
}
