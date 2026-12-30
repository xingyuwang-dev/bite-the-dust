import { Engine } from '@babylonjs/core/Engines/engine'
import { GameFlow } from './GameFlow'
import { InputManager } from '../input/InputManager'
import { PhysicsWorld } from '../physics/PhysicsWorld'
import { StandaloneAdapter } from '../platform/StandaloneAdapter'
import { GameplayScene } from '../scenes/GameplayScene'
import { drivingConfig, simulationStep } from '../data/balance'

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
  private discardNextDelta = true
  private telemetry?: HTMLElement
  private kickStatus?: HTMLElement
  private kickRecharge?: HTMLProgressElement
  private feedback?: HTMLElement
  private chainLog?: HTMLElement
  private encounter?: HTMLElement

  constructor(root: HTMLElement) {
    this.root = root
  }

  async start(): Promise<void> {
    this.root.innerHTML = `
      <main class="shell">
        <header class="masthead">
          <div class="brand"><span class="eyebrow">DUST VALLEY / FIELD TEST 02</span><h1>BITE THE DUST</h1></div>
          <div class="phase"><span class="phase-dot"></span>M2 PROTOTYPE</div>
        </header>
        <section class="game-shell" aria-label="Game prototype">
          <div class="viewport"><canvas id="game-canvas" aria-label="Dust Valley 3D scene"></canvas>
            <div class="scene-tag">DUST VALLEY <span>◇</span> GREYBOX</div>
            <div class="scene-state" id="scene-state" role="status">LOADING HAVOK…</div>
            <div class="ride-hud"><span id="ride-telemetry">0 m</span><span id="kick-state">KICK READY</span><progress id="kick-recharge" max="1" value="1" aria-label="Kick cooldown"></progress></div>
            <div class="hit-feedback" id="hit-feedback">GET ALONGSIDE · KICK LEFT OR RIGHT</div>
          </div>
          <aside class="control-bar">
            <div class="instructions"><span class="key">A/D</span><span>STEER</span><i></i><span class="key">Q/E</span><span>OR LMB/RMB · KICK</span><i></i><span class="key wide">ESC</span><span>PAUSE</span></div>
            <div class="actions"><button id="reset-encounter" type="button">RESTART</button><button id="debug-toggle" type="button">DEBUG <span>⌁</span></button><button id="pause-toggle" type="button" disabled>PAUSE <span>Ⅱ</span></button></div>
          </aside>
        </section>
        <section id="debug-panel" class="debug-panel" aria-label="Debug metrics" hidden>
          <div class="debug-heading"><span>LIVE TELEMETRY</span><button id="probe-button" type="button" disabled>DROP TEST BODY ↗</button></div>
          <div id="debug-metrics" class="debug-metrics"></div>
          <button id="print-chain" type="button">PRINT CHAIN LOG</button>
          <pre id="encounter-summary"></pre><pre id="chain-log"></pre>
        </section>
        <footer><span>BUILD 0.3 // DAMAGE & CHAIN TEST</span><span>+Z FORWARD &nbsp;·&nbsp; HAVOK PHYSICS V2</span></footer>
      </main>`
    this.canvas = this.root.querySelector<HTMLCanvasElement>('#game-canvas')!
    this.status = this.root.querySelector<HTMLElement>('#scene-state')!
    this.pauseButton = this.root.querySelector<HTMLButtonElement>('#pause-toggle')!
    this.debug = this.root.querySelector<HTMLElement>('#debug-panel')!
    this.metrics = this.root.querySelector<HTMLElement>('#debug-metrics')!
    this.telemetry = this.root.querySelector<HTMLElement>('#ride-telemetry')!
    this.kickStatus = this.root.querySelector<HTMLElement>('#kick-state')!
    this.kickRecharge = this.root.querySelector<HTMLProgressElement>('#kick-recharge')!
    this.feedback = this.root.querySelector<HTMLElement>('#hit-feedback')!
    this.chainLog = this.root.querySelector<HTMLElement>('#chain-log')!
    this.encounter = this.root.querySelector<HTMLElement>('#encounter-summary')!
    this.root.querySelector('#reset-encounter')!.addEventListener('click', this.resetEncounter)
    this.root.querySelector('#print-chain')!.addEventListener('click', this.printChain)
    this.root.querySelector<HTMLButtonElement>('#debug-toggle')!.addEventListener('click', this.toggleDebug)
    this.root.querySelector<HTMLButtonElement>('#probe-button')!.addEventListener('click', this.dropProbe)
    this.pauseButton.addEventListener('click', this.togglePause)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('resize', this.onResize)
    window.addEventListener('pagehide', this.dispose)
    window.addEventListener('blur', this.onBlur)
    window.addEventListener('focus', this.onFocus)
    document.addEventListener('visibilitychange', this.onVisibilityChange)
    this.flow.setPaused('hidden', document.hidden)

    await this.platform.initialize()
    if (this.disposed) return
    this.engine = new Engine(this.canvas, false, { preserveDrawingBuffer: false, stencil: true,
      deterministicLockstep: true, lockstepMaxSteps: 6, timeStep: simulationStep })
    this.gameplay = new GameplayScene(this.engine)
    this.physics = new PhysicsWorld(this.gameplay.scene)
    this.input = new InputManager(this.canvas)
    await this.physics.initialize(this.gameplay.road, this.abort.signal)
    if (this.disposed) return
    this.gameplay.connectPhysics(this.physics)
    // Babylon 独占 60 Hz 步进：输入/规则 → Havok → 碰撞队列，不再使用第二套累加器。
    this.gameplay.scene.onBeforeStepObservable.add(() => {
      if (this.flow.state === 'playing') this.gameplay!.update(simulationStep, this.input!.readFrame())
    })
    this.gameplay.scene.onAfterStepObservable.add(() => {
      if (this.flow.state === 'playing') this.gameplay!.afterPhysics(simulationStep)
    })
    this.gameplay.scene.onBeforeRenderObservable.add(() => {
      if (this.flow.state === 'playing') this.gameplay!.render(Math.min(this.engine!.getDeltaTime() / 1000, 0.1))
    })
    this.flow.ready()
    this.pauseButton.disabled = false
    this.root.querySelector<HTMLButtonElement>('#probe-button')!.disabled = false
    this.onResize()
    this.syncState()
    this.engine.runRenderLoop(this.renderFrame)
  }

  private renderFrame = (): void => {
    if (!this.engine || !this.gameplay || !this.input || !this.physics) return
    const skipStep = this.discardNextDelta
    const deltaSeconds = skipStep ? 0 : Math.min(this.engine.getDeltaTime() / 1000, 0.1)
    this.discardNextDelta = false
    this.gameplay.scene.render(true, skipStep || this.flow.state !== 'playing')
    this.updateHUD()
    this.debugElapsed += deltaSeconds
    if (this.debugElapsed > 0.25) {
      this.debugElapsed = 0
      this.updateMetrics()
    }
  }

  private onResize = (): void => {
    if (!this.engine || !this.canvas) return
    // Cap only the 3D backbuffer; HTML controls remain at CSS resolution.
    const scale = Math.max(1, this.canvas.clientWidth / 640, this.canvas.clientHeight / 360)
    this.engine.setHardwareScalingLevel(scale)
  }

  private onVisibilityChange = (): void => {
    this.flow.setPaused('hidden', document.hidden)
    if (document.hidden) this.input?.clear()
    this.syncState()
  }

  private onBlur = (): void => {
    this.flow.setPaused('blur', true)
    this.syncState()
  }

  private onFocus = (): void => {
    this.flow.setPaused('blur', false)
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

  private resetEncounter = (): void => {
    this.input?.clear()
    this.gameplay?.resetEncounter()
    this.updateHUD(); this.updateMetrics()
  }

  private printChain = (): void => {
    console.info('Chain log (fixed ticks, damage and fatal attribution)', JSON.stringify(this.gameplay?.chain.log ?? [], null, 2))
  }

  private syncState(): void {
    if (!this.gameplay || !this.status || !this.pauseButton) return
    const playing = this.flow.state === 'playing'
    this.gameplay.scene.physicsEnabled = playing
    this.input?.setEnabled(playing)
    if (playing !== this.running) {
      this.discardNextDelta = true
      if (playing) this.platform.onGameplayStarted()
      else this.platform.onGameplayStopped()
      this.running = playing
    }
    this.status.textContent = playing ? 'HAVOK READY  /  RUNNING' : 'PAUSED'
    this.status.classList.toggle('paused', !playing)
    this.pauseButton.innerHTML = playing ? 'PAUSE <span>Ⅱ</span>' : 'RESUME <span>▶</span>'
    this.updateMetrics()
  }

  private updateHUD(): void {
    if (!this.gameplay || !this.telemetry || !this.kickStatus || !this.kickRecharge || !this.feedback) return
    const game = this.gameplay
    const telemetry = `${Math.round(drivingConfig.cruiseSpeed * 3.6)} KM/H · ${Math.floor(game.driving.travelDistance)} m · ${game.chain.defeated} KO · BEST ×${game.chain.bestChain}`
    if (this.telemetry.textContent !== telemetry) this.telemetry.textContent = telemetry
    const kick = game.combat.phase === 'idle' ? 'KICK READY' : `${game.combat.side === -1 ? 'LEFT' : 'RIGHT'} · ${game.combat.phase.toUpperCase()}`
    if (this.kickStatus.textContent !== kick) this.kickStatus.textContent = kick
    this.kickRecharge.value = 1 - game.combat.cooldownRemaining / game.combat.duration
    if (this.feedback.textContent !== game.feedback) this.feedback.textContent = game.feedback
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
      ['CHAIN ID', this.gameplay.chain.currentChain],
      ['CHAIN KOs', String(this.gameplay.chain.chainKills.get(this.gameplay.chain.currentChain) ?? 0)],
      ['BEST CHAIN', String(this.gameplay.chain.bestChain)],
      ['BODIES', String(this.physics.bodyCount)],
      ['DISTANCE', `${Math.floor(this.gameplay.driving.travelDistance)} m`],
      ['PLAYER X', this.gameplay.driving.x.toFixed(2)],
      ['ATTACKS', String(this.gameplay.combat.attackId)],
      ['HITS', String(this.gameplay.hitCount)],
      ['KICK', this.gameplay.combat.phase.toUpperCase()],
      ['JS HEAP', memory ? `${(memory.usedJSHeapSize / 1024 / 1024).toFixed(1)} MB` : 'N/A'],
    ]
    this.metrics.innerHTML = values.map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`).join('')
    if (this.encounter) this.encounter.textContent = this.gameplay.encounterSummary
    if (this.chainLog) this.chainLog.textContent = this.gameplay.chain.log.slice(-12).map(e =>
      `t${e.tick} ${e.chainId} ${e.cause} ${e.sourceId} → ${e.targetId} ${e.hpBefore}→${e.hpAfter}${e.destroyed ? ' KO' : ''}${e.relativeSpeed === undefined ? '' : ` @${e.relativeSpeed.toFixed(1)}m/s`}`).join('\n') || 'No chain events yet.'
  }

  dispose = (): void => {
    if (this.disposed) return
    this.disposed = true
    this.abort.abort()
    this.flow.dispose()
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('pagehide', this.dispose)
    window.removeEventListener('blur', this.onBlur)
    window.removeEventListener('focus', this.onFocus)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.root.querySelector('#debug-toggle')?.removeEventListener('click', this.toggleDebug)
    this.root.querySelector('#probe-button')?.removeEventListener('click', this.dropProbe)
    this.root.querySelector('#reset-encounter')?.removeEventListener('click', this.resetEncounter)
    this.root.querySelector('#print-chain')?.removeEventListener('click', this.printChain)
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
