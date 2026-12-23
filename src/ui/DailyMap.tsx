import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { api, ApiError, type Daily, type DailyAnswer } from '../account/api'
import type { Account } from '../account/useAccount'
import { deserializeMap, TERRAIN } from '../core/map'
import { routeCost, walk } from '../daily/walk'
import { MapRenderer } from '../render/MapRenderer'
import { PALETTES, type Theme } from '../render/palette'
import { Dialog } from './Dialog'
import { SignIn } from './SignIn'

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

const verdict = (cost: number, best: number) =>
  cost <= best
    ? `Your route costs ${cost}. That’s the best possible!`
    : `Your route costs ${cost}. The best costs ${best}, so you were ${Math.max(1, Math.round((cost / best - 1) * 100))}% over.`

export function DailyMap({ account, theme, onClose }: { account: Account; theme: Theme; onClose(): void }) {
  const [daily, setDaily] = useState<Daily | null>(null)
  const [error, setError] = useState('')
  const [route, setRoute] = useState<number[]>([])
  const [answer, setAnswer] = useState<DailyAnswer | null>(null)
  const [sending, setSending] = useState(false)
  const name = account.user?.name

  useEffect(() => {
    let current = true
    api<Daily>('/daily').then(
      (found) => {
        if (!current) return
        setDaily(found)
        setError('')
        setRoute((drawn) => (drawn[0] === found.map.s ? drawn : [found.map.s]))
      },
      (problem: Error) => current && setError(problem.message),
    )
    return () => {
      current = false
    }
    // Signing in or out changes whose entry is shown.
  }, [name])

  const map = useMemo(() => deserializeMap(daily?.map), [daily?.map])
  const mine = daily?.mine ?? null
  const shown = mine?.path ?? route
  const arrived = !!map && route[route.length - 1] === map.goal
  const locked = !!mine || sending

  const send = async () => {
    setSending(true)
    setError('')
    try {
      const found = await api<DailyAnswer>('/daily', 'POST', { day: daily!.day, path: route })
      setAnswer(found)
      if (found.standing) setDaily(found.standing)
    } catch (problem) {
      setError((problem as Error).message)
      if (problem instanceof ApiError && problem.status === 409) {
        const fresh = await api<Daily>('/daily').catch(() => null)
        if (fresh) {
          setDaily(fresh)
          setRoute((drawn) => (fresh.day === daily!.day ? drawn : [fresh.map.s]))
        }
      }
    }
    setSending(false)
  }

  return (
    <Dialog title="Daily map" wide onClose={onClose}>
      {!daily || !map ? (
        <p className="empty">{error || 'Fetching today’s map…'}</p>
      ) : (
        <div className="daily">
          <div>
            <p>
              {mine
                ? `${verdict(mine.cost, mine.best)} A new map arrives at midnight UTC.`
                : 'Drag from the start to the goal, looking for the cheapest way. Go back over your route to rub it out.'}
            </p>
            <Board
              label={`Daily map, ${map.w} by ${map.h} cells. Use the arrow keys to draw.`}
              map={map}
              theme={theme}
              route={shown}
              best={mine?.bestPath}
              locked={locked}
              onRoute={(next) => {
                setRoute(next)
                setAnswer(null)
              }}
            />
            <div className="daily-costs">
              {TERRAIN.map(({ name: ground, cost }) => (
                <span key={ground}>{ground} <b>{cost === Infinity ? 'blocked' : cost}</b></span>
              ))}
            </div>
          </div>
          <div className="daily-side">
            {!mine && (
              <>
                <p className="daily-cost">
                  <span>Cost so far</span>
                  <strong>{routeCost(map, route)}</strong>
                </p>
                <div className="stack">
                  <button type="button" className="btn primary wide" disabled={!arrived || sending} onClick={() => void send()}>
                    {name ? 'Enter my route' : 'Check my route'}
                  </button>
                  <button type="button" className="btn wide" disabled={route.length < 2 || sending} onClick={() => { setRoute([map.start]); setAnswer(null) }}>
                    Start over
                  </button>
                </div>
                {name && <small>One entry a day, so take your time. The leaderboard shows your GitHub username.</small>}
                {answer && !answer.saved && <p role="status"><strong>{verdict(answer.cost, answer.best)}</strong></p>}
                {!name && (
                  <>
                    <p className="quiet">Sign in to join the leaderboard.</p>
                    <SignIn account={account} />
                  </>
                )}
              </>
            )}
            {mine && (
              <p className="daily-key">
                <span><i className="key-route" style={{ background: PALETTES[theme].route }} /> Yours</span>
                <span><i className="key-dash" /> Best route</span>
              </p>
            )}
            {error && <p className="warn" role="alert">{error}</p>}
            <h3>Leaderboard</h3>
            {daily.board.length ? (
              <table className="board">
                <thead><tr><th>Place</th><th>Name</th><th>Cost</th></tr></thead>
                <tbody>
                  {daily.board.map((row, i) => (
                    <tr key={i} aria-current={row.name === name || undefined}>
                      <td>{row.rank}</td>
                      <td>{row.name}</td>
                      <td>{row.cost}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="quiet">Nobody has entered yet today.</p>
            )}
            {mine && <p className="quiet">You are number {mine.rank} of {daily.players}.</p>}
          </div>
        </div>
      )}
    </Dialog>
  )
}

interface BoardProps {
  label: string
  map: NonNullable<ReturnType<typeof deserializeMap>>
  theme: Theme
  route: number[]
  best?: number[]
  locked: boolean
  onRoute(route: number[]): void
}

function Board({ label, map, theme, route, best, locked, onRoute }: BoardProps) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<MapRenderer | null>(null)
  const [width, setWidth] = useState(0)
  // Several pointer moves can arrive before React renders again.
  const latest = useRef(route)
  useEffect(() => {
    latest.current = route
  }, [route])

  useLayoutEffect(() => {
    renderer.current = new MapRenderer(canvas.current!)
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    if (!width) return
    renderer.current!.resize(width, (width * map.h) / map.w, devicePixelRatio || 1)
    renderer.current!.draw({
      map, theme, playhead: null, result: null, lab: null, reveal: 0, inspect: -1,
      drawn: { mine: route, best },
      hover: locked ? -1 : route[route.length - 1],
    })
  }, [map, theme, route, best, locked, width])

  const reach = (cell: number) => {
    if (cell < 0 || locked) return
    const next = walk(map, latest.current, cell)
    if (next === latest.current) return
    latest.current = next
    onRoute(next)
  }
  const at = (event: React.PointerEvent) => {
    const bounds = canvas.current!.getBoundingClientRect()
    return renderer.current!.cellAt(map, event.clientX - bounds.left, event.clientY - bounds.top)
  }

  return (
    <div className="daily-board" ref={box} style={{ aspectRatio: `${map.w} / ${map.h}` }}>
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-label={label}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          reach(at(event))
        }}
        onPointerMove={(event) => event.buttons && reach(at(event))}
        onKeyDown={(event) => {
          const arrow = ARROWS[event.key]
          if (!arrow) return
          event.preventDefault()
          const end = latest.current[latest.current.length - 1]
          const x = (end % map.w) + arrow[0]
          const y = Math.floor(end / map.w) + arrow[1]
          if (x >= 0 && y >= 0 && x < map.w && y < map.h) reach(y * map.w + x)
        }}
      />
    </div>
  )
}
