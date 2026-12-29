export type GameState = 'loading' | 'playing' | 'paused' | 'disposed'

export class GameFlow {
  private current: GameState = 'loading'
  private readonly pauseReasons = new Set<string>()

  get state(): GameState {
    return this.current
  }

  ready(): void {
    if (this.current !== 'loading') return
    this.current = this.pauseReasons.size > 0 ? 'paused' : 'playing'
  }

  setPaused(reason: string, paused: boolean): void {
    if (this.current === 'disposed') return
    if (paused) this.pauseReasons.add(reason)
    else this.pauseReasons.delete(reason)
    if (this.current !== 'loading') {
      this.current = this.pauseReasons.size > 0 ? 'paused' : 'playing'
    }
  }

  isPausedBy(reason: string): boolean {
    return this.pauseReasons.has(reason)
  }

  dispose(): void {
    this.pauseReasons.clear()
    this.current = 'disposed'
  }
}
