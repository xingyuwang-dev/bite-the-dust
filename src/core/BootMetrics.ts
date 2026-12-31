export type BootStage = 'bootstrap' | 'runtimeReady' | 'engineReady' | 'physicsReady' | 'openingAssetsReady' | 'firstGameVisual' | 'firstPlayable'
interface FrameReadiness { visible: boolean; sceneReady: boolean; controlsEnabled: boolean; simulationSteps: number; hasBodies: boolean }
interface ResourceRecord {
  path: string; type: string; startMs: number; durationMs: number
  transferBytes: number; encodedBytes: number; decodedBytes: number; cached: boolean
}

export class BootMetrics {
  readonly stages: Partial<Record<BootStage, number>> = {}
  attempt = 0
  failure?: { stage: string; message: string }
  private resources?: ResourceRecord[]
  private readonly onStage: (stage: BootStage) => void

  constructor(onStage: (stage: BootStage) => void = () => {}) { this.onStage = onStage }
  begin(): void {
    this.attempt++
    this.failure = undefined; this.resources = undefined
    for (const key of Object.keys(this.stages) as BootStage[]) {
      performance.clearMarks(`dust:${key}`)
      delete this.stages[key]
    }
    this.mark('bootstrap')
  }
  mark(stage: BootStage): void {
    if (this.stages[stage] !== undefined) return
    this.stages[stage] = performance.now()
    performance.clearMarks(`dust:${stage}`)
    performance.mark(`dust:${stage}`)
    this.onStage(stage)
  }
  frame(readiness: FrameReadiness): void {
    if (!readiness.visible || !readiness.sceneReady || this.failure) return
    if (this.stages.engineReady !== undefined) this.mark('firstGameVisual')
    if (this.stages.physicsReady === undefined || this.stages.openingAssetsReady === undefined ||
      !readiness.controlsEnabled || !readiness.hasBodies || readiness.simulationSteps < 2) return
    if (this.stages.firstGameVisual === undefined || this.stages.firstPlayable !== undefined) return
    this.mark('firstPlayable')
    this.resources = this.readResources(this.stages.firstPlayable!)
  }
  fail(stage: string, error: unknown): void {
    this.failure = { stage, message: error instanceof Error ? error.message : String(error) }
  }
  private readResources(cutoff = Infinity): ResourceRecord[] {
    const entries = [
      ...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource'),
    ] as PerformanceResourceTiming[]
    return entries.filter(e => e.responseEnd <= cutoff && e.name.startsWith(location.origin)).map(e => ({
      path: new URL(e.name).pathname, type: e.entryType === 'navigation' ? 'html' : new URL(e.name).pathname.split('.').pop() ?? e.initiatorType,
      startMs: Math.round(e.startTime), durationMs: Math.round(e.duration),
      transferBytes: e.transferSize, encodedBytes: e.encodedBodySize, decodedBytes: e.decodedBodySize,
      cached: e.transferSize === 0 && e.decodedBodySize > 0,
    }))
  }
  snapshot(): object {
    const resources = this.resources ?? this.readResources()
    const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null
    return {
      build: import.meta.env.PROD ? 'production' : 'development',
      profile: document.querySelector<HTMLMetaElement>('meta[name="boot-profile"]')?.content ?? 'unlabelled',
      timeOrigin: performance.timeOrigin, attempt: this.attempt, failure: this.failure ?? null,
      fcpMs: fcp === null ? null : Math.round(fcp),
      stagesMs: Object.fromEntries(Object.entries(this.stages).map(([name, value]) => [name, Math.round(value)])),
      viewport: { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight,
        rawDpr: window.devicePixelRatio, renderWidth: canvas?.width ?? null, renderHeight: canvas?.height ?? null,
        effectivePixelRatio: canvas?.clientWidth ? Number((canvas.width / canvas.clientWidth).toFixed(3)) : null },
      bytes: { transfer: resources.reduce((sum, e) => sum + e.transferBytes, 0),
        encoded: resources.reduce((sum, e) => sum + e.encodedBytes, 0), decoded: resources.reduce((sum, e) => sum + e.decodedBytes, 0) },
      resources, userAgent: navigator.userAgent,
    }
  }
}
