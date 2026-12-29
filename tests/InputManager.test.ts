import { afterEach, describe, expect, it, vi } from 'vitest'
import { InputManager } from '../src/input/InputManager'

const send = (target: EventTarget, type: string, properties: object = {}): Event => {
  const event = Object.assign(new Event(type, { cancelable: true }), properties)
  target.dispatchEvent(event)
  return event
}

afterEach(() => vi.unstubAllGlobals())

describe('input lifecycle', () => {
  it('uses attack edges, ignores repeats, and discards input entered while paused', () => {
    const windowTarget = new EventTarget()
    const canvas = new EventTarget()
    vi.stubGlobal('window', windowTarget)
    const input = new InputManager(canvas as HTMLCanvasElement)
    input.setEnabled(true)
    send(windowTarget, 'keydown', { code: 'KeyQ', repeat: false })
    expect(input.readFrame().kickLeftPressed).toBe(true)
    send(windowTarget, 'keydown', { code: 'KeyQ', repeat: true })
    expect(input.readFrame().kickLeftPressed).toBe(false)
    send(windowTarget, 'keydown', { code: 'KeyA' })
    expect(input.readFrame().moveX).toBe(-1)
    input.setEnabled(false)
    send(windowTarget, 'keydown', { code: 'KeyD' })
    send(canvas, 'pointerdown', { button: 2 })
    input.setEnabled(true)
    expect(input.readFrame()).toEqual({ moveX: 0, kickLeftPressed: false, kickRightPressed: false })
    send(canvas, 'pointerdown', { button: 2 })
    expect(input.readFrame().kickRightPressed).toBe(true)
    expect(input.readFrame().kickRightPressed).toBe(false)
    send(windowTarget, 'keydown', { code: 'KeyD' })
    send(windowTarget, 'blur')
    expect(input.readFrame().moveX).toBe(0)
    expect(send(canvas, 'contextmenu').defaultPrevented).toBe(true)
    input.dispose()
    send(windowTarget, 'keydown', { code: 'KeyD' })
    expect(input.readFrame().moveX).toBe(0)
  })
})
