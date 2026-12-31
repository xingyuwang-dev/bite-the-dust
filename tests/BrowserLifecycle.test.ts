import { afterEach, describe, expect, it, vi } from 'vitest'
import { BrowserLifecycle } from '../src/core/BrowserLifecycle'
import { GameFlow } from '../src/core/GameFlow'
import { GameClock } from '../src/core/GameClock'

afterEach(() => vi.unstubAllGlobals())

it('keeps hidden, ad, user and bfcache pauses independent and disposes only on a real exit', () => {
  const win = new EventTarget()
  const doc = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true })
  vi.stubGlobal('window', win); vi.stubGlobal('document', doc)
  const flow = new GameFlow(); flow.ready()
  const dispose = vi.fn()
  const lifecycle = new BrowserLifecycle((reason, value) => flow.setPaused(reason, value), dispose)
  flow.setPaused('manual', true); flow.setPaused('ad', true)
  doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange'))
  win.dispatchEvent(new Event('blur'))
  win.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }))
  expect(dispose).not.toHaveBeenCalled()
  doc.hidden = false; win.dispatchEvent(new Event('pageshow')); win.dispatchEvent(new Event('focus'))
  expect([...flow.reasons].sort()).toEqual(['ad', 'manual'])
  flow.setPaused('ad', false); flow.setPaused('ad', false)
  expect(flow.state).toBe('paused')
  flow.setPaused('manual', false); expect(flow.state).toBe('playing')
  win.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: false }))
  expect(dispose).toHaveBeenCalledTimes(1)
  lifecycle.dispose(); win.dispatchEvent(new Event('blur'))
  expect(flow.isPausedBy('blur')).toBe(false)
})

describe('game clock resume boundary', () => {
  it('discards hidden time and the first resumed delta, including repeated resume notifications', () => {
    const clock = new GameClock()
    clock.setRunning(true)
    expect(clock.frame(1000).skipSimulation).toBe(true)
    expect(clock.frame(1000 / 60).skipSimulation).toBe(false)
    clock.setRunning(false)
    expect(clock.frame(60_000)).toEqual({ skipSimulation: true, seconds: 0 })
    clock.setRunning(true); clock.setRunning(true)
    expect(clock.frame(60_000)).toEqual({ skipSimulation: true, seconds: 0 })
    expect(clock.frame(1000 / 60).seconds).toBeCloseTo(1 / 60)
    clock.reset(); expect(clock.frame(1000 / 60).skipSimulation).toBe(true)
  })
})
