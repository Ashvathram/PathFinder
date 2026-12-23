import type { ReactNode } from 'react'
import type { LabId } from '../labs/types'
import { PALETTES, type Theme } from '../render/palette'
import { gradient } from './gradient'

/** Colour key for the specialist modes, each of which paints something different. */
export function LabKey({ id, theme }: { id: LabId; theme: Theme }) {
  const palette = PALETTES[theme]
  const shades = (from: string, to: string) => (
    <span key="ramp">
      {from} <i className="key-ramp" style={{ background: gradient(palette.ink[0]) }} /> {to}
    </span>
  )
  const dot = (text: string) => (
    <span key="dot"><i className="key-dot" style={{ background: palette.route }} /> {text}</span>
  )
  const line = (text: string, colour = palette.route) => (
    <span key={text}><i className="key-route" style={{ background: colour }} /> {text}</span>
  )
  const parts: Record<LabId, ReactNode[]> = {
    dstar: [shades('Latest search first', 'last'), line('Route ahead'), line('Travelled', palette.pin)],
    flow: [shades('Near the goal', 'far'), dot('Traveller')],
    cbs: [
      <span key="team">{palette.team.slice(0, 3).map((c) => <i key={c} className="key-dot" style={{ background: c }} />)} Travellers</span>,
      <span key="goal"><i className="key-ring" style={{ borderColor: palette.team[0] }} /> Its goal</span>,
      <span key="clash"><i className="key-ring" style={{ borderColor: palette.route }} /> Collision</span>,
    ],
    rrt: [line('Branches', palette.frontier[0]), line('Route')],
    rrtstar: [line('Branches', palette.frontier[0]), line('Best route so far')],
    qlearning: [shades('Learned: poor', 'good'), dot('Learner'), line('Learned route')],
    ants: [shades('Scent: weak', 'strong'), dot('Ant'), line('Best route')],
  }
  return <>{parts[id]}</>
}
