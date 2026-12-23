import { benchMap, MAPS, type Ground, type Score } from './bench'

const scope = self as unknown as {
  onmessage: (event: MessageEvent<{ ground: Ground; seed: number }>) => void
  postMessage(message: { done: number; scores: Score[] }): void
}

scope.onmessage = ({ data }) => {
  // A practice lap, so the first algorithm isn't timed before the browser has optimised anything.
  for (let i = 0; i < 4; i++) benchMap(data.ground, data.seed + 1, i)
  const scores: Score[] = []
  for (let i = 0; i < MAPS; i++) {
    scores.push(...benchMap(data.ground, data.seed, i))
    if (i % 4 === 3) scope.postMessage({ done: i + 1, scores: i + 1 === MAPS ? scores : [] })
  }
}
