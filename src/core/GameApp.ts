import '../style.css'
import type { BootMetrics } from './BootMetrics'
import type { AudioManager } from '../audio/AudioManager'
import { Engine } from '@babylonjs/core/Engines/engine'
import { GameFlow } from './GameFlow'
import type { PauseReason } from './GameFlow'
import { BrowserLifecycle } from './BrowserLifecycle'
import { GameClock, maxFrameDeltaMs } from './GameClock'
import { RenderScaleController } from '../rendering/RenderScaleController'
import { AdaptiveQuality } from '../rendering/AdaptiveQuality'
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation'
import { FrameSamples } from './FrameSamples'
import { InputManager } from '../input/InputManager'
import { PhysicsWorld } from '../physics/PhysicsWorld'
import { StandaloneAdapter } from '../platform/StandaloneAdapter'
import { GameplayScene } from '../scenes/GameplayScene'
import { drivingConfig, simulationStep } from '../data/balance'

// 限制进入 Babylon 累积器的帧间隔，六个固定步即可清完本帧，长卡顿不会留下秒级欠账。
class SimulationEngine extends Engine {
  override getDeltaTime(): number { return Math.min(super.getDeltaTime(), maxFrameDeltaMs) }
}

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
  private readonly clock = new GameClock()
  private lifecycle?: BrowserLifecycle
  private renderScale?: RenderScaleController
  private failurePanel?: HTMLElement
  private retryStarted?: number
  private retryMs?: number
  private telemetry?: HTMLElement
  private kickStatus?: HTMLElement
  private kickRecharge?: HTMLProgressElement
  private feedback?: HTMLElement
  private chainLog?: HTMLElement
  private encounter?: HTMLElement

  private readonly boot: BootMetrics
  private readonly audio: AudioManager
  private readonly onFailure: (error: unknown) => void
  private simulationSteps = 0
  private instrumentation?: SceneInstrumentation
  private readonly frameSamples = new FrameSamples()
  private readonly cpuSamples = new FrameSamples()
  private readonly updateSamples = new FrameSamples()
  private readonly physicsSamples = new FrameSamples()
  private readonly adaptiveQuality = new AdaptiveQuality()
  private qualityMode: 'auto' | 'full' | 'low' = 'auto'
  private physicsStarted = 0
  private lastFrameAt = 0
  private physicsBinary?: ArrayBuffer

  constructor(root: HTMLElement, services: { boot: BootMetrics; audio: AudioManager; onFailure: (error: unknown) => void; physicsBinary: ArrayBuffer }) {
    this.root = root; this.boot = services.boot; this.audio = services.audio; this.onFailure = services.onFailure
    this.physicsBinary = services.physicsBinary
  }

  async start(): Promise<void> {
    this.root.innerHTML = `
      <main class="shell">
        <header class="masthead">
          <div class="brand"><span class="eyebrow">DUST VALLEY / FIELD TEST 02</span><h1>BITE THE DUST</h1></div>
          <div class="phase"><span class="phase-dot"></span>M3 PROTOTYPE</div>
        </header>
        <section class="game-shell" aria-label="Game prototype">
          <div class="viewport"><canvas id="game-canvas" aria-label="Dust Valley 3D scene" tabindex="0"></canvas>
            <div class="scene-tag">DUST VALLEY <span>◇</span> GREYBOX</div>
            <div class="scene-state" id="scene-state" role="status">LOADING HAVOK…</div>
            <div class="ride-hud"><span id="ride-telemetry">0 m</span><span id="kick-state">KICK READY</span><progress id="kick-recharge" max="1" value="1" aria-label="Kick cooldown"></progress></div>
            <div class="hit-feedback" id="hit-feedback">GET ALONGSIDE · KICK LEFT OR RIGHT</div>
            <section id="failure-panel" class="failure-panel" role="dialog" aria-modal="true" aria-labelledby="failure-title" hidden>
              <div><span class="eyebrow">CONVOY MISSED</span><h2 id="failure-title">ONE MORE SHOT</h2>
                <p>Get alongside. Kick left or right to start a chain.</p>
                <button id="retry" type="button">RETRY · FREE</button></div>
            </section>
          </div>
          <div class="touch-controls" aria-label="Touch controls">
            <div id="steer-control" class="steer-control" role="group" aria-label="Hold left or right to steer" tabindex="0"><span>◀</span><small>HOLD TO STEER</small><span>▶</span></div>
            <div class="touch-kicks"><button id="kick-left" type="button" aria-label="Kick left">◀ KICK</button><button id="kick-right" type="button" aria-label="Kick right">KICK ▶</button></div>
          </div>
          <aside class="control-bar">
            <div class="instructions"><span class="key">A/D</span><span>STEER</span><i></i><span class="key">Q/E</span><span>OR LMB/RMB · KICK</span><i></i><span class="key wide">ESC</span><span>PAUSE</span></div>
            <div class="actions"><button id="reset-encounter" type="button">RESTART</button><button id="debug-toggle" type="button">DEBUG <span>⌁</span></button><button id="pause-toggle" type="button" disabled>PAUSE <span>Ⅱ</span></button></div>
          </aside>
        </section>
        <section id="debug-panel" class="debug-panel" aria-label="Debug metrics" hidden>
          <div class="debug-heading"><span>LIVE TELEMETRY</span><button id="probe-button" type="button" disabled>DROP TEST BODY ↗</button></div>
          <div id="debug-metrics" class="debug-metrics"></div>
          <button id="test-ad-pause" type="button">TEST AD PAUSE</button>
          <button id="stress-encounter" type="button">LOAD M3 STRESS ENCOUNTER</button>
          <button id="detail-toggle" type="button">QUALITY: AUTO</button>
          <button id="print-chain" type="button">PRINT CHAIN LOG</button>
          <button id="print-boot" type="button">PRINT STARTUP REPORT</button><pre id="boot-metrics"></pre>
          <pre id="encounter-summary"></pre><pre id="chain-log"></pre>
        </section>
        <footer><span>BUILD 0.3 // ENVIRONMENT & CHAIN TEST</span><span>+Z FORWARD &nbsp;·&nbsp; HAVOK PHYSICS V2</span></footer>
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
    this.failurePanel = this.root.querySelector<HTMLElement>('#failure-panel')!
    this.root.querySelector('#print-boot')!.addEventListener('click', this.printBoot)
    this.root.querySelector('#retry')!.addEventListener('click', this.resetEncounter)
    this.root.querySelector('#test-ad-pause')!.addEventListener('click', this.testAdPause)
    this.root.querySelector('#stress-encounter')!.addEventListener('click', this.startStress)
    this.root.querySelector('#detail-toggle')!.addEventListener('click', this.toggleDetail)
    this.root.querySelector('#reset-encounter')!.addEventListener('click', this.resetEncounter)
    this.root.querySelector('#print-chain')!.addEventListener('click', this.printChain)
    this.root.querySelector<HTMLButtonElement>('#debug-toggle')!.addEventListener('click', this.toggleDebug)
    this.root.querySelector<HTMLButtonElement>('#probe-button')!.addEventListener('click', this.dropProbe)
    this.pauseButton.addEventListener('click', this.togglePause)
    this.lifecycle = new BrowserLifecycle(this.setPaused, this.dispose)

    await this.platform.initialize()
    if (this.disposed) return
    this.engine = new SimulationEngine(this.canvas, false, { preserveDrawingBuffer: false, stencil: true,
      deterministicLockstep: true, lockstepMaxSteps: 6, timeStep: simulationStep })
    this.boot.mark('engineReady')
    this.gameplay = new GameplayScene(this.engine)
    this.instrumentation = new SceneInstrumentation(this.gameplay.scene)
    this.physics = new PhysicsWorld(this.gameplay.scene)
    this.input = new InputManager(this.canvas, {
      steer: this.root.querySelector<HTMLElement>('#steer-control')!,
      left: this.root.querySelector<HTMLElement>('#kick-left')!,
      right: this.root.querySelector<HTMLElement>('#kick-right')!,
      pause: this.togglePause, debug: this.toggleDebug,
    })
    await this.physics.initialize(this.gameplay.road, this.abort.signal, this.physicsBinary)
    if (this.disposed) return
    this.physicsBinary = undefined
    this.boot.mark('physicsReady')
    this.gameplay.connectPhysics(this.physics)
    this.boot.mark('openingAssetsReady')
    // Babylon 独占 60 Hz 步进：输入/规则 → Havok → 碰撞队列，不再使用第二套累加器。
    this.gameplay.scene.onBeforeStepObservable.add(() => {
      if (this.flow.state !== 'playing') return
      const updateStarted = performance.now()
      this.gameplay!.update(simulationStep, this.input!.readFrame())
      if (this.retryStarted !== undefined) {
        this.retryMs = performance.now() - this.retryStarted
        performance.clearMeasures('retry-to-control')
        performance.measure('retry-to-control', { start: this.retryStarted })
        this.retryStarted = undefined
      }
      if (this.gameplay!.failed) { this.flow.fail(); this.syncState(); this.root.querySelector<HTMLButtonElement>('#retry')!.focus({ preventScroll: true }) }
      this.updateSamples.add(performance.now() - updateStarted)
      this.physicsStarted = performance.now()
    })
    this.gameplay.scene.onAfterStepObservable.add(() => {
      if (this.flow.state === 'playing' && this.physicsStarted) this.physicsSamples.add(performance.now() - this.physicsStarted)
      if (this.flow.state === 'playing') { this.gameplay!.afterPhysics(simulationStep); this.simulationSteps++ }
    })
    this.gameplay.scene.onBeforeRenderObservable.add(() => {
      if (this.flow.state === 'playing') this.gameplay!.render(Math.min(this.engine!.getDeltaTime() / 1000, 0.1))
    })
    this.flow.ready()
    this.pauseButton.disabled = false
    this.root.querySelector<HTMLButtonElement>('#probe-button')!.disabled = false
    this.renderScale = new RenderScaleController(this.engine, this.canvas, aspect => {
      this.input?.clear()
      this.gameplay?.resize(aspect)
    })
    this.syncState()
    this.canvas.focus({ preventScroll: true })
    this.engine.runRenderLoop(this.renderFrame)
  }

  private renderFrame = (): void => {
    if (!this.engine || !this.gameplay || !this.input || !this.physics) return
    const frame = this.clock.frame(this.engine.getDeltaTime())
    const started = performance.now()
    if (this.lastFrameAt && this.flow.state === 'playing') {
      const interval = started - this.lastFrameAt
      this.frameSamples.add(interval)
      if (this.qualityMode === 'auto') {
        const low = this.adaptiveQuality.observe(interval)
        if (low !== undefined) this.applyQuality(low)
      }
    }
    this.lastFrameAt = this.flow.state === 'playing' ? started : 0
    try {
      this.gameplay.scene.render(true, frame.skipSimulation)
      this.boot.frame({ visible: !document.hidden, sceneReady: this.gameplay.scene.isReady(),
        controlsEnabled: this.flow.state === 'playing', simulationSteps: this.simulationSteps, hasBodies: this.physics.bodyCount > 0 })
    } catch (error) { this.onFailure(error); return }
    this.updateHUD()
    if (this.flow.state === 'playing') this.cpuSamples.add(performance.now() - started)
    this.debugElapsed += Math.min(this.engine.getDeltaTime() / 1000, 0.1)
    if (this.debugElapsed > 0.25) {
      this.debugElapsed = 0
      this.updateMetrics()
    }
  }

  private setPaused = (reason: PauseReason, paused: boolean): void => {
    this.input?.clear()
    this.flow.setPaused(reason, paused)
    this.syncState()
  }

  private testAdPause = (): void => {
    const paused = !this.flow.isPausedBy('ad')
    this.setPaused('ad', paused)
    this.root.querySelector('#test-ad-pause')!.textContent = paused ? 'END TEST AD' : 'TEST AD PAUSE'
  }

  private togglePause = (): void => {
    if (this.flow.state === 'loading' || this.flow.state === 'disposed' || this.flow.state === 'failed') return
    this.setPaused('manual', !this.flow.isPausedBy('manual'))
    this.canvas?.focus({ preventScroll: true })
  }

  private toggleDebug = (): void => {
    this.input?.clear()
    if (this.debug) this.debug.hidden = !this.debug.hidden
    this.updateMetrics()
  }

  private dropProbe = (): void => {
    this.physics?.dropProbe()
    this.updateMetrics()
  }

  private resetEncounter = (): void => {
    this.resetWithMode()
  }

  private startStress = (): void => { this.resetWithMode('stress') }

  private toggleDetail = (): void => {
    if (!this.gameplay) return
    this.qualityMode = this.qualityMode === 'auto' ? 'full' : this.qualityMode === 'full' ? 'low' : 'auto'
    if (this.qualityMode === 'auto') this.adaptiveQuality.reset(this.gameplay.lowDetail)
    else this.applyQuality(this.qualityMode === 'low')
    this.root.querySelector('#detail-toggle')!.textContent = `QUALITY: ${this.qualityMode.toUpperCase()}`
    this.updateMetrics()
  }

  private applyQuality(low: boolean): void {
    this.gameplay?.setLowDetail(low)
    this.renderScale?.setLowDetail(low)
    this.updateMetrics()
  }

  private resetWithMode(mode?: 'stress'): void {
    this.input?.clear()
    const started = performance.now()
    this.gameplay?.resetEncounter(mode)
    this.frameSamples.reset(); this.cpuSamples.reset(); this.updateSamples.reset(); this.physicsSamples.reset()
    this.adaptiveQuality.reset(this.gameplay?.lowDetail ?? false)
    this.lastFrameAt = 0
    this.flow.retry()
    this.clock.reset()
    this.syncState()
    this.retryStarted = this.flow.state === 'playing' ? started : undefined
    this.canvas?.focus({ preventScroll: true })
    this.updateHUD(); this.updateMetrics()
  }

  private printBoot = (): void => { console.info('Startup report', this.boot.snapshot()) }

  private printChain = (): void => {
    console.info('Chain log (fixed ticks, damage and fatal attribution)', JSON.stringify(this.gameplay?.chain.log ?? [], null, 2))
  }

  private syncState(): void {
    if (!this.gameplay || !this.status || !this.pauseButton) return
    const playing = this.flow.state === 'playing'
    this.gameplay.scene.physicsEnabled = playing
    this.input?.setEnabled(playing)
    this.clock.setRunning(playing)
    this.audio.setPaused(!playing)
    if (this.failurePanel) this.failurePanel.hidden = this.flow.state !== 'failed'
    this.pauseButton.disabled = this.flow.state === 'failed'
    for (const id of ['kick-left', 'kick-right']) this.root.querySelector<HTMLButtonElement>(`#${id}`)!.disabled = !playing
    if (playing !== this.running) {
      if (playing) this.platform.onGameplayStarted()
      else this.platform.onGameplayStopped()
      this.running = playing
    }
    this.status.textContent = playing ? 'HAVOK READY  /  RUNNING' : this.flow.state === 'failed' ? 'CONVOY MISSED' : 'PAUSED'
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
    if (!this.metrics || !this.engine || !this.gameplay || !this.physics || this.debug?.hidden) return
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
    const values: [string, string][] = [
      ['AUDIO', this.audio.status.toUpperCase()],
      ['AUDIO CONTEXT', this.audio.contextState],
      ['FPS', this.engine.getFps().toFixed(0)],
      ['ENCOUNTER', this.gameplay.mode.toUpperCase()],
      ['LOW DETAIL', this.gameplay.lowDetail ? 'ON' : 'OFF'],
      ['QUALITY MODE', this.qualityMode.toUpperCase()],
      ['FRAME P95', `${this.frameSamples.p95.toFixed(1)} ms / ${this.frameSamples.count}`],
      ['CPU FRAME P95', `${this.cpuSamples.p95.toFixed(1)} ms`],
      ['RULES P95', `${this.updateSamples.p95.toFixed(1)} ms`],
      ['PHYSICS P95', `${this.physicsSamples.p95.toFixed(1)} ms / ${this.physicsSamples.count}`],
      ['DRAW CALLS', String(this.instrumentation?.drawCallsCounter.current ?? 0)],
      ['SCENE MESHES', String(this.gameplay.scene.meshes.length)],
      ['STATE', this.flow.state.toUpperCase()],
      ['PAUSE REASONS', this.flow.reasons.join(', ') || '—'],
      ['POINTER IDs', this.input?.activePointerIds.join(', ') || '—'],
      ['MOVE INTENT', String(this.input?.intent.moveX ?? 0)],
      ['RETRY TO CONTROL', this.retryMs === undefined ? '—' : `${this.retryMs.toFixed(0)} ms`],
      ['CANVAS CSS', `${this.canvas?.clientWidth} × ${this.canvas?.clientHeight}`],
      ['RENDER SIZE', `${this.engine.getRenderWidth()} × ${this.engine.getRenderHeight()}`],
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
    this.root.querySelector('#boot-metrics')!.textContent = JSON.stringify(this.boot.snapshot(), null, 2)
    if (this.encounter) this.encounter.textContent = this.gameplay.encounterSummary
    if (this.chainLog) this.chainLog.textContent = this.gameplay.chain.log.slice(-12).map(e =>
      `t${e.tick} ${e.chainId} ${e.cause} ${e.sourceId} → ${e.targetId} ${e.hpBefore}→${e.hpAfter}${e.destroyed ? ' KO' : ''}${e.relativeSpeed === undefined ? '' : ` @${e.relativeSpeed.toFixed(1)}m/s`}`).join('\n') || 'No chain events yet.'
  }

  dispose = (): void => {
    if (this.disposed) return
    this.disposed = true
    this.abort.abort()
    this.audio.setPaused(true)
    this.root.querySelector('#print-boot')?.removeEventListener('click', this.printBoot)
    this.flow.dispose()
    this.lifecycle?.dispose()
    this.renderScale?.dispose()
    this.root.querySelector('#retry')?.removeEventListener('click', this.resetEncounter)
    this.root.querySelector('#test-ad-pause')?.removeEventListener('click', this.testAdPause)
    this.root.querySelector('#stress-encounter')?.removeEventListener('click', this.startStress)
    this.root.querySelector('#detail-toggle')?.removeEventListener('click', this.toggleDetail)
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
    this.instrumentation?.dispose()
    this.gameplay?.dispose()
    this.engine?.dispose()
  }
}
