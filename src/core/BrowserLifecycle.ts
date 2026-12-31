import type { PauseReason } from './GameFlow'

export class BrowserLifecycle {
  private readonly pause: (reason: PauseReason, active: boolean) => void
  private readonly disposePage: () => void
  constructor(pause: (reason: PauseReason, active: boolean) => void, disposePage: () => void) {
    this.pause = pause; this.disposePage = disposePage
    document.addEventListener('visibilitychange', this.visibility)
    window.addEventListener('blur', this.blur)
    window.addEventListener('focus', this.focus)
    window.addEventListener('pagehide', this.hide)
    window.addEventListener('pageshow', this.show)
    this.visibility()
    this.pause('blur', !document.hasFocus())
  }
  private visibility = (): void => { this.pause('hidden', document.hidden) }
  private blur = (): void => { this.pause('blur', true) }
  private focus = (): void => { this.pause('blur', false) }
  private hide = (event: PageTransitionEvent): void => {
    this.pause('pagehide', true)
    // bfcache 中保留引擎；真正离开页面才销毁，避免返回后留下已 dispose 的画布。
    if (!event.persisted) this.disposePage()
  }
  private show = (): void => {
    this.visibility()
    this.pause('blur', !document.hasFocus())
    this.pause('pagehide', false)
  }
  dispose(): void {
    document.removeEventListener('visibilitychange', this.visibility)
    window.removeEventListener('blur', this.blur)
    window.removeEventListener('focus', this.focus)
    window.removeEventListener('pagehide', this.hide)
    window.removeEventListener('pageshow', this.show)
  }
}
