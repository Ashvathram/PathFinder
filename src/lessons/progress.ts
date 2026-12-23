const KEY = 'pathfinder.lessons'

export function finishedLessons(): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function finishLesson(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...finishedLessons(), id])]))
  } catch {
    // Only the ticks on the list are lost.
  }
}
