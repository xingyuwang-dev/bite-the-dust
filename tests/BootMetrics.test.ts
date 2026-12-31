import { afterEach, expect, it, vi } from 'vitest'
import { BootMetrics } from '../src/core/BootMetrics'
afterEach(() => vi.unstubAllGlobals())
const ready = { visible: true, sceneReady: true, controlsEnabled: true, simulationSteps: 2, hasBodies: true }
const setup = () => {
  vi.stubGlobal('performance', { now: () => 120, mark: vi.fn(), clearMarks: vi.fn(), getEntriesByType: () => [] })
  vi.stubGlobal('location', { origin: 'http://localhost' })
  const stages: string[] = [], metrics = new BootMetrics(stage => stages.push(stage))
  metrics.begin(); metrics.mark('engineReady'); return { metrics, stages }
}
it('does not confuse shell/visual readiness, physics loading, pause or a single step with playable', () => {
  const { metrics, stages } = setup()
  metrics.frame({ ...ready, sceneReady: false }); expect(stages).not.toContain('firstGameVisual')
  metrics.frame(ready); expect(stages).toContain('firstGameVisual'); expect(stages).not.toContain('firstPlayable')
  metrics.mark('physicsReady'); metrics.mark('openingAssetsReady')
  for (const incomplete of [{ visible: false }, { controlsEnabled: false }, { simulationSteps: 1 }, { hasBodies: false }]) metrics.frame({ ...ready, ...incomplete })
  expect(stages).not.toContain('firstPlayable')
  metrics.frame(ready); metrics.frame(ready)
  expect(stages.filter(s => s === 'firstPlayable')).toHaveLength(1)
})
it('failed attempts cannot report playable; retry resets stages but retains the navigation time base', () => {
  const { metrics } = setup()
  metrics.fail('physics', new Error('network'))
  metrics.frame(ready); expect(metrics.stages.firstPlayable).toBeUndefined()
  metrics.begin(); expect(metrics.attempt).toBe(2); expect(metrics.failure).toBeUndefined()
  expect(metrics.stages).toEqual({ bootstrap: 120 })
})
