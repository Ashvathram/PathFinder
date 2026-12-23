import { lazy, Suspense, useEffect, useState } from 'react'
import { hasSession } from './core/storage'
import { Home } from './pages/Home'
import { Rescue } from './ui/Rescue'
import { routeFor, type Route } from './route'

// Each page arrives only when it is opened, so the first one loads quickly.
const App = lazy(() => import('./App').then((m) => ({ default: m.App })))
const Lessons = lazy(() => import('./pages/Lessons').then((m) => ({ default: m.Lessons })))
const Benchmark = lazy(() => import('./pages/Benchmark').then((m) => ({ default: m.Benchmark })))

const current = () => routeFor(location.hash, location.search, hasSession())

export function Root() {
  const [route, setRoute] = useState<Route>(current)
  useEffect(() => {
    // Clearing a hash by hand should not throw anyone out of the page they are on.
    const follow = () => location.hash && setRoute(current())
    addEventListener('hashchange', follow)
    return () => removeEventListener('hashchange', follow)
  }, [])
  return (
    <Rescue><Suspense fallback={<p className="loading" role="status">Loading…</p>}>
      {route.page === 'home' && <Home />}
      {route.page === 'app' && <App />}
      {route.page === 'lessons' && <Lessons id={route.lesson} />}
      {route.page === 'benchmark' && <Benchmark />}
    </Suspense></Rescue>
  )
}
