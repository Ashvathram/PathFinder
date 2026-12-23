/** Binary min-heap of cells, ordered by key and then by tie-breaker. */
export class Heap {
  private items: number[] = []
  private keys: number[] = []
  private ties: number[] = []

  get size() {
    return this.items.length
  }

  peekKey(): number {
    return this.keys.length ? this.keys[0] : Infinity
  }

  peekTie(): number {
    return this.ties.length ? this.ties[0] : Infinity
  }

  peek(): number {
    return this.items[0]
  }

  push(item: number, key: number, tie = 0) {
    let i = this.items.length
    this.items.push(item)
    this.keys.push(key)
    this.ties.push(tie)
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (!this.less(i, parent)) break
      this.swap(i, parent)
      i = parent
    }
  }

  pop(): number {
    const top = this.items[0]
    const last = this.items.length - 1
    this.swap(0, last)
    this.items.pop()
    this.keys.pop()
    this.ties.pop()
    let i = 0
    for (;;) {
      const left = 2 * i + 1
      const right = left + 1
      let best = i
      if (left < last && this.less(left, best)) best = left
      if (right < last && this.less(right, best)) best = right
      if (best === i) return top
      this.swap(i, best)
      i = best
    }
  }

  private less(a: number, b: number) {
    return this.keys[a] < this.keys[b] || (this.keys[a] === this.keys[b] && this.ties[a] < this.ties[b])
  }

  private swap(a: number, b: number) {
    for (const list of [this.items, this.keys, this.ties]) {
      const held = list[a]
      list[a] = list[b]
      list[b] = held
    }
  }
}
