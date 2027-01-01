import { expect, it, vi } from 'vitest'
import { RenderScaleController, renderDimensions } from '../src/rendering/RenderScaleController'
import { AdaptiveQuality } from '../src/rendering/AdaptiveQuality'

it.each([[667, 249, 3], [844, 264, 3], [390, 490, 3], [2560, 650, 2]])('bounds GPU size without stretching %i × %i at DPR %i', (width, height, dpr) => {
  const size = renderDimensions(width, height, dpr, true)
  expect(size.width).toBeLessThanOrEqual(640)
  expect(size.height).toBeLessThanOrEqual(360)
  expect(Math.abs(size.width / size.height - width / height)).toBeLessThan(0.02)
  expect(1 / size.scale).toBeLessThanOrEqual(1.5)
})

it('automatically degrades sustained slow frames and restores after stable frames', () => {
  const quality = new AdaptiveQuality()
  let decision: boolean | undefined
  for (let i = 0; i < 420; i++) decision = quality.observe(30) ?? decision
  expect(decision).toBe(true)
  expect(quality.low).toBe(true)
  for (let i = 0; i < 660; i++) decision = quality.observe(16) ?? decision
  expect(decision).toBe(false)
  expect(quality.low).toBe(false)
  const full = renderDimensions(1214, 650, 2, false)
  const low = renderDimensions(1214, 650, 2, false, 0.75)
  expect(low.width).toBeLessThan(full.width)
  expect(low.height).toBeLessThan(full.height)
  expect(Math.abs(low.width / low.height - full.width / full.height)).toBeLessThan(0.02)
})

it('invalidates input on a 180-degree rotation even when the canvas size stays unchanged', () => {
  const orientation = new EventTarget(), win = new EventTarget()
  const resize = vi.fn(), changed = vi.fn()
  vi.stubGlobal('window', Object.assign(win, { devicePixelRatio: 3, visualViewport: new EventTarget() }))
  vi.stubGlobal('screen', { orientation })
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  const controller = new RenderScaleController({ setHardwareScalingLevel: vi.fn(), resize } as never,
    { clientWidth: 667, clientHeight: 249 } as HTMLCanvasElement, changed)
  try {
    expect(changed).toHaveBeenCalledTimes(1)
    orientation.dispatchEvent(new Event('change'))
    expect(changed).toHaveBeenCalledTimes(2)
    controller.dispose(); orientation.dispatchEvent(new Event('change'))
    expect(changed).toHaveBeenCalledTimes(2)
  } finally { controller.dispose(); vi.unstubAllGlobals() }
})
