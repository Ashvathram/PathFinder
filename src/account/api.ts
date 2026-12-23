import type { SavedMap as MapCode } from '../core/map'

export interface LoggedRun {
  id: string
  title: string
  detail: string
  code: string
  at: string
}

export interface NamedMap {
  id: number
  name: string
  code: string
  updated: string
}

export interface Me {
  user: { name: string } | null
  signIn: { github: boolean; test: boolean }
}

export interface Daily {
  day: string
  map: MapCode
  players: number
  board: { rank: number; name: string; cost: number }[]
  mine: { cost: number; rank: number; path: number[]; best: number; bestPath: number[] } | null
}

export interface DailyAnswer {
  cost: number
  best: number
  saved: boolean
  standing?: Daily
}

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** Status 0 means the server could not be reached at all. */
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: { 'X-PathFinder': '1', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('PathFinder’s server can’t be reached right now.', 0)
  }
  // Without the server, a plain file host may answer with a page instead.
  const data = response.headers.get('Content-Type')?.includes('json') ? await response.json() : null
  if (!data) throw new ApiError('PathFinder’s server can’t be reached right now.', 0)
  if (!response.ok) throw new ApiError(data.error ?? 'Something went wrong.', response.status)
  return data
}
