import { Engine } from '@babylonjs/core/Engines/engine'
import { GameFlow } from './GameFlow'
import { InputManager } from '../input/InputManager'
import { PhysicsWorld } from '../physics/PhysicsWorld'
import { StandaloneAdapter } from '../platform/StandaloneAdapter'
import { GameplayScene } from '../scenes/GameplayScene'

export class GameApp {
  private readonly root: HTMLElement
  private readonly flow = new GameFlow()
  private readonly platform = new StandaloneAdapter()
  private readonly abort = new AbortController()
  private engine?: Engine
  private gameplay?: GameplayScene
  private physics?: PhysicsWorld
  private input?: InputManager
  private canvas?: HTMLCanvasElement
  private status?: HTMLElement
  private pauseButton?: HTMLButtonElement
  private debug?: HTMLElement
  private metrics?: HTMLElement
  private running = false
  private disposed = false
  private debugElapsed = 0

  constructor(root: HTMLElement) {
    this.root = root
  }

  async start(): Promise<void> {
    this.root.innerHTML = `
      <main class="shell">
        <header class="masthead">
          <div class="brand"><span class="eyebrow">DUST VALLEY / FIELD TEST 00</span><h1>BITE THE DUST</h1></div>
          <div class="phase"><span class="phase-dot"></span>M0 PROTOTYPE</div>
        </header>
        <section class="game-shell" aria-label="Game prototype">
          <div class="viewport"><canvas id="game-canvas" aria-label="Dust Valley 3D scene"></canvas>
            <div class="scene-tag">DUST VALLEY <span>◇</span> GREYBOX</div>
            <div class="crosshair" aria-hidden="true">+</div>
            <div class="scene-state" id="scene-state" role="status">LOADING HAVOK…</div>
          </div>
          <aside class="control-bar">
            <div class="instructions"><span class="key">A</span><span class="key">D</span><span>STEER</span><i></i><span class="key wide">ESC</span><span>PAUSE</span></div>
            <div class="actions"><button id="debug-toggle" type="button">DEBUG <span>⌁</span></button><button id="pause-toggle" type="button" disabled>PAUSE <span>Ⅱ</span></button></div>
          </aside>
        </section>
        <section id="debug-panel" class="debug-panel" aria-label="Debug metrics" hidden>
          <div class="debug-heading"><span>LIVE TELEMETRY</span><button id="probe-button" type="button" disabled>DROP TEST BODY ↗</button></div>
          <div id="debug-metrics" class="debug-metrics"></div>
        </section>
        <footer><span>BUILD 0.1 // ENGINE TEST</span><span>+Z FORWARD &nbsp;·&nbsp; HAVOK PHYSICS V2</span></footer>
      </main>`
    this.canvas = this.root.querySelector<HTMLCanvasElement>('#game-canvas')!
    this.status = this.root.querySelector<HTMLElement>('#scene-state')!
    this.pauseButton = this.root.querySelector<HTMLButtonElement>('#pause-toggle')!
    this.debug = this.root.querySelector<HTMLElement>('#debug-panel')!
    this.metrics = this.root.querySelector<HTMLElement>('#debug-metrics')!
    this.root.querySelector<HTMLButtonElement>('#debug-toggle')!.addEventListener('click', this.toggleDebug)
    this.root.querySelector<HTMLButtonElement>('#probe-button')!.addEventListener('click', this.dropProbe)
    this.pauseButton.addEventListener('click', this.togglePause)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('resize', this.onResize)
    window.addEventListener('pagehide', this.dispose)
    document.addEventListener('visibilitychange', this.onVisibilityChange)
    this.flow.setPaused('hidden', document.hidden)

    await this.platform.initialize()
    if (this.disposed) return
    this.engine = new Engine(this.canvas, true, { preserveDrawingBuffer: false, stencil: true })
    this.gameplay = new GameplayScene(this.engine)
    this.physics = new PhysicsWorld(this.gameplay.scene)
    this.input = new InputManager(this.canvas)
    await this.physics.initialize(this.gameplay.road, this.abort.signal)
    if (this.disposed) return
    this.flow.ready()
    this.pauseButton.disabled = false
    this.root.querySelector<HTMLButtonElement>('#probe-button')!.disabled = false
    this.onResize()
    this.syncState()
    this.engine.runRenderLoop(this.renderFrame)
  }

  private renderFrame = (): void => {
    if (!this.engine || !this.gameplay || !this.input || !this.physics) return
    const deltaSeconds = Math.min(this.engine.getDeltaTime() / 1000, 0.05)
    if (this.flow.state === 'playing') {
      this.gameplay.update(deltaSeconds, this.input.readFrame())
      this.physics.update(deltaSeconds)
    }
    this.gameplay.scene.render()
    this.debugElapsed += deltaSeconds
    if (this.debugElapsed > 0.25) {
      this.debugElapsed = 0
      this.updateMetrics()
    }
  }

  private onResize = (): void => {
    this.engine?.resize()
  }

  private onVisibilityChange = (): void => {
    this.flow.setPaused('hidden', document.hidden)
    if (document.hidden) this.input?.clear()
    this.syncState()
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'Escape' && !event.repeat) this.togglePause()
    if (event.code === 'Backquote' && !event.repeat) this.toggleDebug()
  }

  private togglePause = (): void => {
    if (this.flow.state === 'loading' || this.flow.state === 'disposed') return
    this.flow.setPaused('manual', !this.flow.isPausedBy('manual'))
    this.syncState()
  }

  private toggleDebug = (): void => {
    if (this.debug) this.debug.hidden = !this.debug.hidden
    this.updateMetrics()
  }

  private dropProbe = (): void => {
    this.physics?.dropProbe()
    this.updateMetrics()
  }

  private syncState(): void {
    if (!this.gameplay || !this.status || !this.pauseButton) return
    const playing = this.flow.state === 'playing'
    this.gameplay.scene.physicsEnabled = playing
    if (!playing) this.input?.clear()
    if (playing !== this.running) {
      if (playing) this.platform.onGameplayStarted()
      else this.platform.onGameplayStopped()
      this.running = playing
    }
    this.status.textContent = playing ? 'HAVOK READY  /  RUNNING' : 'PAUSED'
    this.status.classList.toggle('paused', !playing)
    this.pauseButton.innerHTML = playing ? 'PAUSE <span>Ⅱ</span>' : 'RESUME <span>▶</span>'
    this.updateMetrics()
  }

  private updateMetrics(): void {
    if (!this.metrics || !this.engine || !this.gameplay || !this.physics) return
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
    const values: [string, string][] = [
      ['FPS', this.engine.getFps().toFixed(0)],
      ['STATE', this.flow.state.toUpperCase()],
      ['ENTITIES', String(this.gameplay.entityCount)],
      ['DYNAMIC BODIES', String(this.physics.dynamicBodyCount)],
      ['COLLISIONS', String(this.physics.collisionEventCount)],
      ['CHAIN ID', '—'],
      ['DISTANCE', '0 m'],
      ['JS HEAP', memory ? `${(memory.usedJSHeapSize / 1024 / 1024).toFixed(1)} MB` : 'N/A'],
    ]
    this.metrics.innerHTML = values.map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`).join('')
  }

  dispose = (): void => {
    if (this.disposed) return
    this.disposed = true
    this.abort.abort()
    this.flow.dispose()
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('pagehide', this.dispose)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.root.querySelector('#debug-toggle')?.removeEventListener('click', this.toggleDebug)
    this.root.querySelector('#probe-button')?.removeEventListener('click', this.dropProbe)
    this.pauseButton?.removeEventListener('click', this.togglePause)
    this.input?.dispose()
    if (this.running) this.platform.onGameplayStopped()
    this.platform.dispose()
    this.engine?.stopRenderLoop(this.renderFrame)
    this.physics?.dispose()
    this.gameplay?.dispose()
    this.engine?.dispose()
  }
}
