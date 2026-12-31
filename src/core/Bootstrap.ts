import { assetManifest, loadOpening, loadPhysicsBinary } from '../assets/AssetManifest'
import { AudioManager } from '../audio/AudioManager'
import { BootMetrics } from './BootMetrics'
import type { BootStage } from './BootMetrics'
import type { GameApp } from './GameApp'

export class Bootstrap {
  private readonly root: HTMLElement
  private readonly shell: HTMLElement
  private readonly status: HTMLElement
  private readonly retry: HTMLButtonElement
  private readonly audio = new AudioManager(document.body)
  private readonly metrics = new BootMetrics(stage => this.onStage(stage))
  private app?: GameApp
  private download?: AbortController
  private generation = 0
  private loading = false
  private disposed = false

  constructor(root: HTMLElement) {
    this.root = root
    this.shell = document.querySelector<HTMLElement>('#boot-shell')!
    this.status = document.querySelector<HTMLElement>('#boot-status')!
    this.retry = document.querySelector<HTMLButtonElement>('#boot-retry')!
    this.retry.addEventListener('click', this.start)
    window.addEventListener('pagehide', this.onPageHide)
  }
  start = async (): Promise<void> => {
    if (this.loading || this.disposed) return
    this.loading = true
    this.retry.hidden = true; this.shell.hidden = false
    this.shell.dataset.state = 'loading'
    document.querySelector<HTMLElement>('#boot-error')!.textContent = ''
    this.metrics.begin()
    const generation = ++this.generation
    this.download = new AbortController()
    try {
      const [{ GameApp }, physicsBinary] = await Promise.all([
        loadOpening().then(module => {
          if (!this.disposed && generation === this.generation) this.metrics.mark('runtimeReady')
          return module
        }),
        loadPhysicsBinary(this.download.signal),
      ])
      if (this.disposed) return
      this.app = new GameApp(this.root, { boot: this.metrics, audio: this.audio, onFailure: this.fail, physicsBinary })
      await this.app.start()
    } catch (error) {
      this.fail(error)
    } finally { this.loading = false }
  }
  private fail = (error: unknown): void => {
    if (this.disposed) return
    this.generation++
    this.download?.abort()
    this.metrics.fail(this.status.textContent ?? 'startup', error)
    this.app?.dispose(); this.app = undefined
    this.root.replaceChildren()
    this.shell.hidden = false; this.shell.dataset.state = 'failed'
    this.status.textContent = 'Could not prepare the road. Retry when your connection is ready.'
    document.querySelector<HTMLElement>('#boot-error')!.textContent = this.metrics.failure!.message
    this.retry.hidden = false
    console.error('Game startup failed', this.metrics.snapshot())
  }
  private onStage(stage: BootStage): void {
    const labels: Record<BootStage, string> = {
      bootstrap: 'Loading the game…', runtimeReady: 'Preparing the road…', engineReady: 'Preparing physics…',
      physicsReady: 'Placing the convoy…', openingAssetsReady: 'Preparing your first frame…',
      firstGameVisual: 'Ready to ride.', firstPlayable: 'Ready to ride.',
    }
    this.status.textContent = labels[stage]
    if (stage === 'firstGameVisual') { this.shell.hidden = true; this.shell.dataset.state = 'ready' }
    if (stage === 'firstPlayable') console.info('Startup report', this.metrics.snapshot(), assetManifest)
  }
  private onPageHide = (event: PageTransitionEvent): void => { if (!event.persisted) this.dispose() }
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.generation++
    this.download?.abort()
    this.retry.removeEventListener('click', this.start)
    window.removeEventListener('pagehide', this.onPageHide)
    this.app?.dispose(); this.audio.dispose()
  }
}
