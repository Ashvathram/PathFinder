export function formatCost(value: number): string {
  return Number.isInteger(+value.toFixed(3)) ? Math.round(value).toLocaleString() : value.toFixed(1)
}

export function formatMs(ms: number): string {
  return ms < 0.1 ? '< 0.1 ms' : ms < 10 ? `${ms.toFixed(1)} ms` : `${Math.round(ms)} ms`
}
