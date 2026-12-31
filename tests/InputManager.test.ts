import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InputManager } from '../src/input/InputManager'

class Surface extends EventTarget {
  dataset: Record<string, string> = {}
  classList = { toggle: vi.fn() }
  captured = new Set<number>()
  isContentEditable = false
  blocked = false
  focus(): void { documentState.activeElement = this; windowTarget.dispatchEvent(new Event('focusin')) }
  contains(element: unknown): boolean { return element === this }
  closest(): object | null { return this.blocked ? {} : null }
  getBoundingClientRect(): { left: number; width: number } { return { left: 0, width: 200 } }
  setPointerCapture(id: number): void { this.captured.add(id) }
  hasPointerCapture(id: number): boolean { return this.captured.has(id) }
  releasePointerCapture(id: number): void { this.captured.delete(id); send(this, 'lostpointercapture', { pointerId: id }) }
}
let windowTarget: EventTarget
let documentState: EventTarget & { activeElement: Surface | null; hidden: boolean }
let canvas: Surface, steer: Surface, left: Surface, right: Surface
let input: InputManager
let pause: ReturnType<typeof vi.fn>
const empty = { moveX: 0, kickLeftPressed: false, kickRightPressed: false }
const send = (target: EventTarget, type: string, properties: object = {}): Event => {
  const event = Object.assign(new Event(type, { cancelable: true }), properties)
  if (type.startsWith('key')) Object.defineProperty(event, 'target', { value: documentState.activeElement })
  target.dispatchEvent(event)
  return event
}
const pointer = (surface: Surface, type: string, id: number, clientX = 20, pointerType = 'touch', button = 0): Event =>
  send(surface, type, { pointerId: id, clientX, pointerType, button })

beforeEach(() => {
  windowTarget = new EventTarget()
  documentState = Object.assign(new EventTarget(), { activeElement: null as Surface | null, hidden: false })
  vi.stubGlobal('window', windowTarget); vi.stubGlobal('document', documentState)
  canvas = new Surface(); steer = new Surface(); left = new Surface(); right = new Surface(); pause = vi.fn()
  input = new InputManager(canvas as unknown as HTMLCanvasElement, { steer: steer as unknown as HTMLElement,
    left: left as unknown as HTMLElement, right: right as unknown as HTMLElement, pause })
  input.setEnabled(true); canvas.focus()
})
afterEach(() => { input.dispose(); vi.unstubAllGlobals() })

describe('unified input lifecycle', () => {
  it('uses attack edges, discards paused input and requires a fresh movement keydown after reset', () => {
    send(windowTarget, 'keydown', { code: 'KeyQ' }); expect(input.readFrame().kickLeftPressed).toBe(true)
    send(windowTarget, 'keydown', { code: 'KeyQ', repeat: true }); expect(input.readFrame()).toEqual(empty)
    send(windowTarget, 'keydown', { code: 'KeyA' }); expect(input.readFrame().moveX).toBe(-1)
    input.setEnabled(false)
    pointer(canvas, 'pointerdown', 1, 20, 'mouse', 2)
    send(windowTarget, 'keydown', { code: 'KeyD' })
    input.setEnabled(true)
    send(windowTarget, 'keydown', { code: 'KeyA', repeat: true })
    expect(input.readFrame()).toEqual(empty)
    pointer(canvas, 'pointerdown', 2, 20, 'mouse', 2)
    expect(input.readFrame().kickRightPressed).toBe(true)
    expect(input.readFrame().kickRightPressed).toBe(false)
  })

  it('preserves editing, menus and browser shortcuts; focus outside controls clears held input', () => {
    send(windowTarget, 'keydown', { code: 'KeyD' })
    new Surface().focus()
    send(windowTarget, 'keydown', { code: 'KeyQ' })
    expect(input.readFrame()).toEqual(empty)
    canvas.focus(); canvas.blocked = true
    send(windowTarget, 'keydown', { code: 'Escape' }); expect(pause).not.toHaveBeenCalled()
    canvas.blocked = false
    send(windowTarget, 'keydown', { code: 'KeyQ', metaKey: true })
    send(windowTarget, 'keydown', { code: 'KeyE', ctrlKey: true })
    expect(input.readFrame()).toEqual(empty)
    send(windowTarget, 'keydown', { code: 'Escape' }); expect(pause).toHaveBeenCalledTimes(1)
  })

  it('supports three simultaneous fingers and moving across the steering dead zone', () => {
    pointer(steer, 'pointerdown', 1)
    pointer(left, 'pointerdown', 2); pointer(right, 'pointerdown', 3)
    expect(input.activePointerIds).toEqual([1, 2, 3])
    expect(input.readFrame()).toEqual({ moveX: -1, kickLeftPressed: true, kickRightPressed: true })
    pointer(left, 'pointerup', 2)
    expect(input.readFrame()).toEqual({ ...empty, moveX: -1 })
    pointer(steer, 'pointermove', 1, 100); expect(input.readFrame().moveX).toBe(0)
    pointer(steer, 'pointermove', 1, 190); expect(input.readFrame().moveX).toBe(1)
    pointer(steer, 'pointerup', 1); expect(input.readFrame()).toEqual(empty)
  })

  it.each(['pointercancel', 'lostpointercapture'])('drops cancelled edges on %s without cancelling the other finger', event => {
    pointer(steer, 'pointerdown', 1)
    pointer(left, 'pointerdown', 2)
    pointer(left, event, 2)
    expect(input.activePointerIds).toEqual([1])
    expect(input.readFrame()).toEqual({ ...empty, moveX: -1 })
    pointer(left, 'pointermove', 2); expect(input.readFrame().kickLeftPressed).toBe(false)
  })

  it('keeps a short tap on normal release, ignores duplicate down and never repeats on capture loss', () => {
    pointer(left, 'pointerdown', 1); pointer(left, 'pointerdown', 1)
    pointer(left, 'pointerup', 1)
    expect(input.readFrame().kickLeftPressed).toBe(true)
    pointer(left, 'lostpointercapture', 1)
    expect(input.readFrame()).toEqual(empty)
  })

  it.each(['blur', 'hidden', 'rotation', 'menu'])('clears captures and pending edges for %s', reason => {
    pointer(steer, 'pointerdown', 1); pointer(right, 'pointerdown', 2)
    if (reason === 'blur') send(windowTarget, 'blur')
    else if (reason === 'hidden') { documentState.hidden = true; send(documentState, 'visibilitychange') }
    else if (reason === 'rotation') input.clear()
    else input.setEnabled(false)
    expect(input.activePointerIds).toEqual([]); expect(steer.captured.size).toBe(0)
    pointer(steer, 'pointermove', 1, 190)
    input.setEnabled(true)
    expect(input.readFrame()).toEqual(empty)
  })

  it('does not turn touch canvas taps into mouse attacks or suppress page context menus', () => {
    pointer(canvas, 'pointerdown', 1)
    expect(input.readFrame()).toEqual(empty)
    expect(send(canvas, 'contextmenu').defaultPrevented).toBe(true)
    expect(send(windowTarget, 'contextmenu').defaultPrevented).toBe(false)
  })

  it('supports keyboard activation of kick buttons and removes all listeners on disposal', () => {
    right.focus(); send(windowTarget, 'keydown', { code: 'Space' })
    expect(input.readFrame().kickRightPressed).toBe(true)
    input.dispose()
    pointer(steer, 'pointerdown', 1); send(windowTarget, 'keydown', { code: 'KeyD' })
    expect(input.readFrame()).toEqual(empty)
  })
})
