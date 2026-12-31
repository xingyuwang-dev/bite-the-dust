import { describe, expect, it } from 'vitest'
import { GameFlow } from '../src/core/GameFlow'

describe('GameFlow', () => {
  it('resumes only after every pause reason clears', () => {
    const flow = new GameFlow()
    flow.setPaused('hidden', true)
    flow.ready()
    expect(flow.state).toBe('paused')
    flow.setPaused('manual', true)
    flow.setPaused('hidden', false)
    expect(flow.state).toBe('paused')
    flow.setPaused('manual', false)
    expect(flow.state).toBe('playing')
  })

  it('does not resume after disposal', () => {
    const flow = new GameFlow()
    flow.ready()
    flow.dispose()
    flow.setPaused('manual', false)
    expect(flow.state).toBe('disposed')
  })
})

it('retry clears failure and manual pause without bypassing hidden pages or ads', () => {
  const flow = new GameFlow(); flow.ready(); flow.fail()
  flow.setPaused('hidden', true); flow.setPaused('ad', true); flow.setPaused('manual', true)
  flow.retry()
  expect(flow.state).toBe('paused'); expect(flow.isPausedBy('manual')).toBe(false)
  flow.setPaused('hidden', false); expect(flow.state).toBe('paused')
  flow.setPaused('ad', false); expect(flow.state).toBe('playing')
  flow.fail(); flow.setPaused('blur', false); expect(flow.state).toBe('failed')
})
