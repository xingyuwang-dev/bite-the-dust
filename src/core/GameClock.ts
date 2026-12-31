export const maxFrameDeltaMs = 100

/** 只决定帧是否推进；固定步进本身仍由 Babylon 唯一执行。 */
export class GameClock {
  private running = false
  private discard = true
  setRunning(running: boolean): void {
    if (running !== this.running) this.discard = true
    this.running = running
  }
  reset(): void { this.discard = true }
  frame(deltaMs: number): { skipSimulation: boolean; seconds: number } {
    const skipSimulation = !this.running || this.discard
    this.discard = false
    return { skipSimulation, seconds: skipSimulation ? 0 : Math.min(deltaMs, maxFrameDeltaMs) / 1000 }
  }
}
