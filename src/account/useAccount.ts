import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, type LoggedRun, type Me, type NamedMap } from './api'
import { HAS_SERVER } from './enabled'
import { loadRuns, storeRuns, withRun } from './localRuns'

const PENDING = 'pathfinder.pending-save'

const SIGN_IN_NOTES: Record<string, string> = {
  done: 'Signed in.',
  cancelled: 'Sign-in was cancelled.',
  expired: 'That sign-in took too long. Please try again.',
  failed: 'GitHub didn’t confirm the sign-in. Please try again.',
}

/** Who is signed in, and what they keep. Signed-out history stays in this browser. */
export function useAccount(say: (note: string) => void) {
  const [me, setMe] = useState<Me | 'loading' | 'offline'>(HAS_SERVER ? 'loading' : 'offline')
  const [runs, setRuns] = useState<LoggedRun[]>(loadRuns)
  const [maps, setMaps] = useState<NamedMap[]>([])
  const user = typeof me === 'object' ? me.user : null
  const signedIn = useRef(false)
  const runsRef = useRef(runs)

  const keepRuns = useCallback((next: LoggedRun[]) => {
    runsRef.current = next
    setRuns(next)
    if (!signedIn.current) storeRuns(next)
  }, [])

  const report = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) {
      signedIn.current = false
      setMaps([])
      keepRuns(loadRuns())
      setMe((now) => (typeof now === 'object' ? { ...now, user: null } : now))
      say('You have been signed out.')
    } else say(error instanceof Error ? error.message : 'Something went wrong.')
  }, [keepRuns, say])

  const refresh = useCallback(async () => {
    try {
      const found = await api<Me>('/me')
      signedIn.current = !!found.user
      setMe(found)
      if (!found.user) return
      // Runs made before signing in move into the account, and leave the browser only once they are safe there.
      const local = loadRuns()
      const stored = local.length
        ? await api<{ runs: LoggedRun[] }>('/runs', 'POST', { runs: local })
        : await api<{ runs: LoggedRun[] }>('/runs')
      storeRuns([])
      keepRuns(stored.runs)
      setMaps((await api<{ maps: NamedMap[] }>('/maps')).maps)
      const pending = sessionStorage.getItem(PENDING)
      if (pending) {
        sessionStorage.removeItem(PENDING)
        const { name, code } = JSON.parse(pending)
        const saved = await api<NamedMap>('/maps', 'POST', { name, code })
        setMaps((all) => [saved, ...all])
        say(`Saved “${saved.name}”.`)
      }
    } catch (error) {
      if (signedIn.current) report(error)
      else setMe('offline')
    }
  }, [keepRuns, report, say])

  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    const url = new URL(location.href)
    const note = SIGN_IN_NOTES[url.searchParams.get('signin') ?? '']
    if (url.searchParams.has('signin')) {
      url.searchParams.delete('signin')
      history.replaceState(null, '', url)
      // Shown after this first render, since it belongs to the page and not to an event.
      if (note) setTimeout(() => say(note))
    }
    if (HAS_SERVER) void refresh()
  }, [refresh, say])

  const guard = async (work: () => Promise<void>) => {
    try {
      await work()
    } catch (error) {
      report(error)
    }
  }

  return {
    me,
    user,
    runs,
    maps,

    addRun(run: LoggedRun) {
      const next = withRun(runsRef.current, run)
      if (next === runsRef.current) return
      keepRuns(next)
      if (signedIn.current) void guard(async () => void (await api('/runs', 'POST', { runs: [run] })))
    },
    removeRun: (id: string) =>
      guard(async () => {
        if (signedIn.current) await api(`/runs/${encodeURIComponent(id)}`, 'DELETE')
        keepRuns(runsRef.current.filter((r) => r.id !== id))
      }),
    clearRuns: () =>
      guard(async () => {
        if (signedIn.current) await api('/runs', 'DELETE')
        keepRuns([])
      }),

    saveMap: (name: string, code: string) =>
      guard(async () => {
        const saved = await api<NamedMap>('/maps', 'POST', { name, code })
        setMaps((all) => [saved, ...all])
        say(`Saved “${saved.name}”.`)
      }),
    /** Finish saving once sign-in has come back here. */
    saveAfterSignIn(name: string, code: string) {
      try {
        sessionStorage.setItem(PENDING, JSON.stringify({ name, code }))
      } catch {
        // They can save again after signing in.
      }
    },
    renameMap: (id: number, name: string) =>
      guard(async () => {
        const saved = await api<NamedMap>(`/maps/${id}`, 'PATCH', { name })
        setMaps((all) => all.map((m) => (m.id === id ? saved : m)))
      }),
    removeMap: (id: number) =>
      guard(async () => {
        await api(`/maps/${id}`, 'DELETE')
        setMaps((all) => all.filter((m) => m.id !== id))
      }),

    signInWithGitHub: () => location.assign('/api/auth/github'),
    signInAsTest: () =>
      guard(async () => {
        await api('/auth/test', 'POST', {})
        await refresh()
        say('Signed in with the test account.')
      }),
    signOut: () =>
      guard(async () => {
        await api('/auth/signout', 'POST', {})
        signedIn.current = false
        setMaps([])
        keepRuns([])
        setMe((now) => (typeof now === 'object' ? { ...now, user: null } : now))
        say('Signed out.')
      }),
    deleteAccount: () =>
      guard(async () => {
        await api('/me', 'DELETE')
        signedIn.current = false
        setMaps([])
        keepRuns([])
        setMe((now) => (typeof now === 'object' ? { ...now, user: null } : now))
        say('Your account and everything in it has been deleted.')
      }),
  }
}

export type Account = ReturnType<typeof useAccount>
