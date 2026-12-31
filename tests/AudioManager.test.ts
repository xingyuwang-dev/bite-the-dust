import { expect, it, vi } from 'vitest'
import { AudioManager } from '../src/audio/AudioManager'
class Context extends EventTarget {
  state: AudioContextState = 'suspended'
  resume = vi.fn(async () => { this.state = 'running' as const })
  suspend = vi.fn(async () => { this.state = 'suspended' as const })
  close = vi.fn(async () => { this.state = 'closed' as const })
}
const create = () => {
  const context = new Context(), factory = vi.fn(() => context)
  const manager = new AudioManager(new EventTarget() as HTMLElement, factory)
  return { manager, context, factory }
}
it('creates no context during boot; simultaneous gesture fallbacks share one context and resume', async () => {
  const { manager, context, factory } = create()
  expect(manager.status).toBe('locked'); expect(factory).not.toHaveBeenCalled()
  manager.setPaused(false)
  const a = manager.unlock(), b = manager.unlock()
  expect(a).toBe(b); expect(context.resume).toHaveBeenCalledTimes(1)
  await a; expect(manager.status).toBe('running'); expect(factory).toHaveBeenCalledTimes(1)
  manager.dispose(); expect(context.close).toHaveBeenCalledTimes(1)
})
it('permits muted play after unlock failure and reuses the context for a later gesture', async () => {
  const { manager, context, factory } = create()
  context.resume.mockRejectedValueOnce(new Error('gesture denied'))
  manager.setPaused(false); await manager.unlock(); expect(manager.status).toBe('failed')
  await manager.unlock(); expect(manager.status).toBe('running'); expect(factory).toHaveBeenCalledTimes(1)
  manager.dispose()
})
it('a late resume cannot bypass a pause and system resume while paused is suspended again', async () => {
  const { manager, context } = create()
  let finish!: () => void
  context.resume.mockImplementationOnce(() => new Promise<void>(resolve => { finish = () => { context.state = 'running'; resolve() } }))
  manager.setPaused(false); const pending = manager.unlock()
  manager.setPaused(true); finish(); await pending
  expect(context.state).toBe('suspended')
  manager.setPaused(false); expect(context.resume).toHaveBeenCalledTimes(1)
  await manager.unlock(); expect(context.state).toBe('running')
  manager.setPaused(true); await Promise.resolve(); await Promise.resolve()
  context.state = 'running'; context.dispatchEvent(new Event('statechange'))
  await Promise.resolve(); expect(context.state).toBe('suspended')
  manager.dispose()
})
it('disposal during a pending unlock closes exactly once and ignores late errors', async () => {
  const { manager, context } = create()
  let reject!: (error: Error) => void
  context.resume.mockImplementationOnce(() => new Promise<void>((_, fail) => { reject = fail }))
  const pending = manager.unlock(); manager.dispose(); manager.dispose(); reject(new Error('closed')); await pending
  expect(manager.status).toBe('disposed'); expect(manager.error).toBeUndefined(); expect(context.close).toHaveBeenCalledTimes(1)
})
