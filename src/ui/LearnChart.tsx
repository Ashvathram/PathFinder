import { memo, useState } from 'react'
import { formatCost } from './format'

const W = 280
const H = 130
const LEFT = 38
const TOP = 10
const BOTTOM = 22

/** Cost of each round so far. Early rounds can cost a hundred times more, hence the log scale. */
export const LearnChart = memo(function LearnChart({ costs, done, optimal }: { costs: Float32Array; done: number; optimal: number }) {
  const [hover, setHover] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const finite = [...costs].filter((c) => c < Infinity)
  const lo = Math.log10(Math.max(1, optimal) * 0.85)
  const hi = Math.log10(Math.max(optimal * 2, ...finite) * 1.1)
  const x = (round: number) => LEFT + (round / Math.max(1, costs.length - 1)) * (W - LEFT - 6)
  const y = (cost: number) => TOP + (1 - (Math.log10(cost) - lo) / (hi - lo)) * (H - TOP - BOTTOM)
  const ticks = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000]
    .filter((t) => Math.log10(t) > lo && Math.log10(t) < hi)
    .filter((_, i, all) => i % Math.ceil(all.length / 4) === 0)

  let line = ''
  let pen = false
  for (let i = 0; i < done; i++) {
    if (costs[i] === Infinity) pen = false
    else {
      line += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(costs[i]).toFixed(1)}`
      pen = true
    }
  }
  const shown = hover !== null && hover < done ? hover : null
  const say = (cost: number) => (cost === Infinity ? 'never arrived' : `cost ${formatCost(cost)}`)

  return (
    <figure className="chart">
      <figcaption>
        <strong>Cost of each round</strong>
        <span>{shown === null ? 'Log scale' : `Round ${shown + 1}: ${say(costs[shown])}`}</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Line chart of cost per round. ${done ? `Round 1: ${say(costs[0])}. Round ${done}: ${say(costs[done - 1])}.` : 'No rounds yet.'} Best possible: ${formatCost(optimal)}.`}
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          const at = ((event.clientX - box.left) / box.width) * W
          setHover(Math.max(0, Math.min(costs.length - 1, Math.round(((at - LEFT) / (W - LEFT - 6)) * (costs.length - 1)))))
        }}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line className="chart-grid" x1={LEFT} x2={W - 6} y1={y(t)} y2={y(t)} />
            <text x={LEFT - 6} y={y(t) + 4} textAnchor="end">{t.toLocaleString()}</text>
          </g>
        ))}
        <line className="chart-best" x1={LEFT} x2={W - 6} y1={y(optimal)} y2={y(optimal)} />
        <path className="chart-line" d={line} />
        <text x={LEFT} y={H - 5}>Round 1</text>
        <text x={W - 6} y={H - 5} textAnchor="end">{costs.length}</text>
        {shown !== null && (
          <>
            <line className="chart-cross" x1={x(shown)} x2={x(shown)} y1={TOP} y2={H - BOTTOM} />
            {costs[shown] < Infinity && <circle className="chart-dot" cx={x(shown)} cy={y(costs[shown])} r={4.5} />}
          </>
        )}
      </svg>
      <p className="chart-note"><i /> Best possible, {formatCost(optimal)}</p>
      <details onToggle={(event) => setTable(event.currentTarget.open)}>
        <summary>Show as a table</summary>
        {table && <div className="chart-table">
          <table>
            <thead><tr><th>Round</th><th>Cost</th></tr></thead>
            <tbody>
              {[...costs.subarray(0, done)].map((cost, i) => (
                <tr key={i}><td>{i + 1}</td><td>{cost === Infinity ? 'Never arrived' : formatCost(cost)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>}
      </details>
    </figure>
  )
})
