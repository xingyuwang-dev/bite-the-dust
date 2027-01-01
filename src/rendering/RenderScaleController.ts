import type { Engine } from '@babylonjs/core/Engines/engine'

export function renderDimensions(width: number, height: number, dpr: number, coarse: boolean, quality = 1): { width: number; height: number; scale: number } {
  // 一个比例同时满足 DPR 上限与灰盒像素预算，不对宽高分别缩放。
  const ratio = Math.min(Math.max(1, dpr), coarse ? 1.5 : 2, 640 / Math.max(1, width), 360 / Math.max(1, height)) * quality
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)), scale: 1 / ratio }
}

export class RenderScaleController {
  private readonly observer: ResizeObserver
  private pending = 0
  private lastWidth = 0
  private lastHeight = 0
  private quality = 1
  private readonly engine: Engine
  private readonly canvas: HTMLCanvasElement
  private readonly changed: (aspect: number) => void
  constructor(engine: Engine, canvas: HTMLCanvasElement, changed: (aspect: number) => void) {
    this.engine = engine; this.canvas = canvas; this.changed = changed
    this.observer = new ResizeObserver(this.schedule)
    this.observer.observe(canvas)
    window.addEventListener('resize', this.schedule)
    window.visualViewport?.addEventListener('resize', this.schedule)
    screen.orientation?.addEventListener('change', this.rotate)
    this.update()
  }
  private schedule = (): void => {
    if (!this.pending) this.pending = requestAnimationFrame(() => { this.pending = 0; this.update() })
  }
  private rotate = (): void => {
    // 180° 翻转可能不改变尺寸，但旧的手指输入仍必须失效。
    this.changed(this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight))
    this.schedule()
  }
  setLowDetail(low: boolean): void {
    const quality = low ? 0.75 : 1
    if (this.quality === quality) return
    this.quality = quality
    this.update()
  }
  private update(): void {
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight
    if (!width || !height) return
    const dimensions = renderDimensions(width, height, window.devicePixelRatio, matchMedia('(pointer: coarse)').matches, this.quality)
    this.engine.setHardwareScalingLevel(dimensions.scale)
    this.engine.resize()
    if (width !== this.lastWidth || height !== this.lastHeight) this.changed(width / height)
    this.lastWidth = width; this.lastHeight = height
  }
  dispose(): void {
    this.observer.disconnect()
    cancelAnimationFrame(this.pending)
    window.removeEventListener('resize', this.schedule)
    window.visualViewport?.removeEventListener('resize', this.schedule)
    screen.orientation?.removeEventListener('change', this.rotate)
  }
}
