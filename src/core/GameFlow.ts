export type GameState = 'loading' | 'playing' | 'paused' | 'failed' | 'disposed'
export type PauseReason = 'manual' | 'hidden' | 'blur' | 'ad' | 'pagehide' | 'system'

export class GameFlow {
  private current: GameState = 'loading'
  private readonly pauseReasons = new Set<PauseReason>()
  private failed = false

  get reasons(): readonly PauseReason[] { return [...this.pauseReasons] }

  get state(): GameState {
    return this.current
  }

  ready(): void {
    if (this.current !== 'loading') return
    this.current = this.pauseReasons.size > 0 ? 'paused' : 'playing'
  }

  setPaused(reason: PauseReason, paused: boolean): void {
    if (this.current === 'disposed') return
    if (paused) this.pauseReasons.add(reason)
    else this.pauseReasons.delete(reason)
    if (this.current !== 'loading') {
      this.current = this.failed ? 'failed' : this.pauseReasons.size > 0 ? 'paused' : 'playing'
    }
  }

  isPausedBy(reason: PauseReason): boolean {
    return this.pauseReasons.has(reason)
  }

  fail(): void {
    if (this.current === 'loading' || this.current === 'disposed') return
    this.failed = true
    this.current = 'failed'
  }

  retry(): void {
    if (this.current === 'loading' || this.current === 'disposed') return
    this.failed = false
    this.setPaused('manual', false)
  }

  dispose(): void {
    this.pauseReasons.clear()
    this.current = 'disposed'
  }
}
