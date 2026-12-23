import { useLayoutEffect, useState } from 'react'
import { loadTheme, saveTheme } from '../core/storage'

export function useTheme() {
  const state = useState(loadTheme)
  const [theme] = state
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    saveTheme(theme)
  }, [theme])
  return state
}
