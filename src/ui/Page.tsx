import { useEffect, useRef, type ReactNode } from 'react'
import type { Theme } from '../render/palette'
import { Icon } from './icons'

const LINKS = [
  ['#/lessons', 'Lessons'],
  ['#/benchmark', 'Benchmark'],
]

interface Props {
  title: string
  here?: string
  theme: Theme
  onTheme(theme: Theme): void
  className?: string
  children: ReactNode
}

/** The frame around every page except the map itself. */
export function Page({ title, here, theme, onTheme, className = '', children }: Props) {
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)
  useEffect(() => {
    document.title = title
    // After following a link, start reading at the top of the new page.
    if (!first.current || location.hash) main.current?.focus({ preventScroll: true })
    first.current = false
    main.current?.closest('.page')?.scrollTo(0, 0)
  }, [title])
  return (
    <div className={`page ${className}`}>
      <a className="skip" href="#content" onClick={(e) => { e.preventDefault(); main.current?.focus() }}>Skip to content</a>
      <header className="page-bar">
        <a className="wordmark" href="#/home">PathFinder</a>
        <nav aria-label="Pages">
          {LINKS.map(([to, name]) => (
            <a key={to} href={to} aria-current={here === to ? 'page' : undefined}>{name}</a>
          ))}
        </nav>
        <button type="button" className="icon-btn" aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'} onClick={() => onTheme(theme === 'dark' ? 'light' : 'dark')}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
        <a className="btn" href="#/app">Open the map</a>
      </header>
      <main ref={main} id="content" tabIndex={-1}>{children}</main>
    </div>
  )
}
