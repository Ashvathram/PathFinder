import { expect, it } from 'vitest'
import { routeFor } from './route'

it('finds the right page for an address', () => {
  expect(routeFor('', '', false)).toEqual({ page: 'home' })
  expect(routeFor('', '', true)).toEqual({ page: 'app' })
  expect(routeFor('#/home', '', true)).toEqual({ page: 'home' })
  expect(routeFor('#/app', '', false)).toEqual({ page: 'app' })
  expect(routeFor('#m=abcDEF_-1', '', false)).toEqual({ page: 'app' })
  expect(routeFor('', '?signin=done', false)).toEqual({ page: 'app' })
  expect(routeFor('#/lessons', '', false)).toEqual({ page: 'lessons' })
  expect(routeFor('#/lessons/astar', '', false)).toEqual({ page: 'lessons', lesson: 'astar' })
  expect(routeFor('#/nonsense', '', true)).toEqual({ page: 'home' })
})
