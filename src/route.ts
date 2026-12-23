import { codeInHash } from './share/code'

export type Route = { page: 'home' | 'app' | 'benchmark' } | { page: 'lessons'; lesson?: string }

/** Which page an address means. A bare address opens the map for people who have used it before. */
export function routeFor(hash: string, search: string, visited: boolean): Route {
  if (codeInHash(hash) || new URLSearchParams(search).has('signin')) return { page: 'app' }
  const [page, lesson] = hash.replace(/^#\/?/, '').split('/')
  if (page === 'lessons') return lesson ? { page, lesson } : { page }
  if (page === 'app' || page === 'benchmark' || page === 'home') return { page }
  return { page: !hash && visited ? 'app' : 'home' }
}
