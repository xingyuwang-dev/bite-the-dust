export type AudioStatus = 'locked' | 'unlocking' | 'running' | 'suspended' | 'failed' | 'disposed'
type AudioContextPort = Pick<AudioContext, 'state' | 'resume' | 'suspend' | 'close' | 'addEventListener' | 'removeEventListener'>

export class AudioManager {
  private context?: AudioContextPort
  private unlocking?: Promise<void>
  private suspending?: Promise<void>
  private paused = true
  private disposed = false
  private readonly root: HTMLElement
  private readonly create: () => AudioContextPort
  error?: string

  constructor(root: HTMLElement, create: () => AudioContextPort = () => new AudioContext()) {
    this.root = root; this.create = create
    root.addEventListener('pointerdown', this.onGesture, true)
    root.addEventListener('keydown', this.onGesture, true)
    root.addEventListener('touchend', this.onGesture, true)
  }
  get status(): AudioStatus {
    if (this.disposed) return 'disposed'
    if (this.error) return 'failed'
    if (this.unlocking) return 'unlocking'
    if (!this.context) return 'locked'
    return this.context.state === 'running' ? 'running' : 'suspended'
  }
  get contextState(): string { return this.context?.state ?? 'not-created' }

  private onGesture = (event: Event): void => {
    if (!event.isTrusted) return
    const target = event.target as HTMLElement | null
    if (!target?.closest('#app, #boot-shell') || target.closest('input, textarea, select, [contenteditable="true"]')) return
    if (event instanceof KeyboardEvent && (event.repeat || event.metaKey || event.ctrlKey || event.altKey)) return
    // resume 必须在真实手势同步调用链中发起，不能等待引擎/资源加载。
    void this.unlock()
  }
  unlock(): Promise<void> {
    if (this.disposed) return Promise.resolve()
    if (this.unlocking) return this.unlocking
    this.error = undefined
    try {
      if (!this.context) {
        this.context = this.create()
        this.context.addEventListener('statechange', this.onStateChange)
      }
      if (this.context.state === 'running') return this.paused ? this.suspend() : Promise.resolve()
      const resume = this.context.resume()
      this.unlocking = resume.then(async () => {
        if (!this.disposed && this.paused) await this.suspend()
      }).catch((error: unknown) => {
        if (!this.disposed) this.error = error instanceof Error ? error.message : String(error)
      }).finally(() => { this.unlocking = undefined })
      return this.unlocking
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error)
      return Promise.resolve()
    }
  }
  private onStateChange = (): void => {
    if (!this.disposed && this.paused && this.context?.state === 'running') void this.suspend()
  }
  private suspend(): Promise<void> {
    if (this.suspending) return this.suspending
    if (!this.context || this.context.state !== 'running') return Promise.resolve()
    this.suspending = this.context.suspend().catch((error: unknown) => {
      if (!this.disposed) this.error = error instanceof Error ? error.message : String(error)
    }).finally(() => { this.suspending = undefined })
    return this.suspending
  }
  setPaused(paused: boolean): void {
    this.paused = paused
    if (paused) void this.suspend()
    // 恢复后若系统仍挂起音频，下一次手势再解锁；静音不阻塞游戏恢复。
  }
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.root.removeEventListener('pointerdown', this.onGesture, true)
    this.root.removeEventListener('keydown', this.onGesture, true)
    this.root.removeEventListener('touchend', this.onGesture, true)
    this.context?.removeEventListener('statechange', this.onStateChange)
    void this.context?.close().catch(() => {})
  }
}
