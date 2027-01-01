import { FrameSamples } from '../core/FrameSamples'

// 帧间隔在固定窗口内持续超预算才降级，恢复也需要多次稳定窗口，避免来回跳档。
export class AdaptiveQuality {
  private readonly samples = new FrameSamples(180)
  private framesSinceCheck = 0
  private highChecks = 0
  private healthyChecks = 0
  low = false

  observe(frameMs: number): boolean | undefined {
    if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) return
    this.samples.add(frameMs)
    if (this.samples.count < 180) return
    if (++this.framesSinceCheck < 120) return
    this.framesSinceCheck = 0
    if (!this.low) {
      this.highChecks = this.samples.p95 > 24 ? this.highChecks + 1 : 0
      if (this.highChecks < 2) return
      this.low = true; this.highChecks = 0; this.healthyChecks = 0
    } else {
      this.healthyChecks = this.samples.p95 < 18 ? this.healthyChecks + 1 : 0
      if (this.healthyChecks < 3) return
      this.low = false; this.highChecks = 0; this.healthyChecks = 0
    }
    return this.low
  }

  reset(low = this.low): void {
    this.low = low; this.samples.reset()
    this.framesSinceCheck = 0; this.highChecks = 0; this.healthyChecks = 0
  }
}
