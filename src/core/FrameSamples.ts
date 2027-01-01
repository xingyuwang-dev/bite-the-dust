// 固定窗口，避免长时间 Debug 试玩本身积累内存。
export class FrameSamples {
  private readonly values: number[] = []
  private readonly capacity: number
  constructor(capacity = 600) { this.capacity = capacity }
  add(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) return
    if (this.values.length === this.capacity) this.values.shift()
    this.values.push(ms)
  }
  get count(): number { return this.values.length }
  get p95(): number {
    if (!this.values.length) return 0
    const sorted = [...this.values].sort((a, b) => a - b)
    return sorted[Math.ceil(sorted.length * 0.95) - 1]
  }
  reset(): void { this.values.length = 0 }
}
