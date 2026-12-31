export interface PlayerInputFrame {
  moveX: -1 | 0 | 1
  kickLeftPressed: boolean
  kickRightPressed: boolean
}

type Action = 'steer' | 'left' | 'right' | 'mouse'
interface PointerInput { element: HTMLElement; action: Action; moveX: -1 | 0 | 1 }
interface InputControls {
  steer?: HTMLElement
  left?: HTMLElement
  right?: HTMLElement
  pause?: () => void
  debug?: () => void
}

export class InputManager {
  private readonly held = new Set<string>()
  private readonly pressed = new Map<string, 'left' | 'right'>()
  private readonly pointers = new Map<number, PointerInput>()
  private readonly surfaces = new Map<HTMLElement, Action>()
  private enabled = false

  private readonly canvas: HTMLCanvasElement
  private readonly controls: InputControls

  constructor(canvas: HTMLCanvasElement, controls: InputControls = {}) {
    this.canvas = canvas; this.controls = controls
    this.surfaces.set(canvas, 'mouse')
    if (controls.steer) this.surfaces.set(controls.steer, 'steer')
    if (controls.left) this.surfaces.set(controls.left, 'left')
    if (controls.right) this.surfaces.set(controls.right, 'right')
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.clear)
    window.addEventListener('focusin', this.onFocusIn)
    document.addEventListener('visibilitychange', this.onVisibilityChange)
    for (const surface of this.surfaces.keys()) {
      surface.addEventListener('pointerdown', this.onPointerDown)
      surface.addEventListener('pointermove', this.onPointerMove)
      surface.addEventListener('pointerup', this.onPointerUp)
      surface.addEventListener('pointercancel', this.onPointerCancel)
      surface.addEventListener('lostpointercapture', this.onPointerCancel)
      surface.addEventListener('contextmenu', this.onContextMenu)
    }
  }

  private ownsFocus(): boolean {
    return [...this.surfaces.keys()].some(surface => surface === document.activeElement || surface.contains(document.activeElement))
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (!this.ownsFocus() || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
    const element = event.target as HTMLElement | null
    if (element?.isContentEditable || element?.closest('input, textarea, select, [role="dialog"], [role="menu"]')) return
    if (event.code === 'Escape') { event.preventDefault(); this.clear(); this.controls.pause?.(); return }
    if (event.code === 'Backquote') { event.preventDefault(); this.clear(); this.controls.debug?.(); return }
    if (!this.enabled) return
    if (event.code === 'KeyA' || event.code === 'KeyD') this.held.add(event.code)
    if (event.code === 'KeyQ') this.pressed.set(event.code, 'left')
    if (event.code === 'KeyE') this.pressed.set(event.code, 'right')
    if (event.code === 'Space' || event.code === 'Enter') {
      const action = this.surfaces.get(document.activeElement as HTMLElement)
      if (action === 'left' || action === 'right') { event.preventDefault(); this.pressed.set(event.code, action) }
    }
  }

  private onKeyUp = (event: KeyboardEvent): void => { this.held.delete(event.code) }
  private onFocusIn = (): void => { if (!this.ownsFocus()) this.clear() }
  private onVisibilityChange = (): void => { if (document.hidden) this.clear() }

  private steerAt(element: HTMLElement, clientX: number): -1 | 0 | 1 {
    const bounds = element.getBoundingClientRect()
    const position = (clientX - bounds.left) / bounds.width - 0.5
    return Math.abs(position) < 0.12 ? 0 : position < 0 ? -1 : 1
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (!this.enabled || this.pointers.has(event.pointerId)) return
    const element = event.currentTarget as HTMLElement
    const action = this.surfaces.get(element)!
    // 触屏空白画面不映射左键，避免玩家点画面时意外出脚。
    if (action === 'mouse' && event.pointerType !== 'mouse') { this.canvas.focus({ preventScroll: true }); return }
    if (action === 'mouse' ? event.button !== 0 && event.button !== 2 : event.button !== 0) return
    event.preventDefault()
    element.focus({ preventScroll: true })
    const pointer: PointerInput = { element, action, moveX: action === 'steer' ? this.steerAt(element, event.clientX) : 0 }
    this.pointers.set(event.pointerId, pointer)
    if (action !== 'steer') this.pressed.set(`pointer-${event.pointerId}`, action === 'mouse' ? event.button === 0 ? 'left' : 'right' : action)
    try { element.setPointerCapture(event.pointerId) } catch { /* 指针已被系统取消时仍由 cancel/blur 清理。 */ }
    this.updateControls()
  }

  private onPointerMove = (event: PointerEvent): void => {
    const pointer = this.pointers.get(event.pointerId)
    if (!pointer || pointer.action !== 'steer') return
    pointer.moveX = this.steerAt(pointer.element, event.clientX)
    this.updateControls()
  }

  private finishPointer(event: PointerEvent, cancelled: boolean): void {
    const pointer = this.pointers.get(event.pointerId)
    if (!pointer) return
    this.pointers.delete(event.pointerId)
    // 普通松手保留尚未消费的短按；取消只丢弃这根手指的边沿。
    if (cancelled) this.pressed.delete(`pointer-${event.pointerId}`)
    if (pointer.element.hasPointerCapture(event.pointerId)) pointer.element.releasePointerCapture(event.pointerId)
    this.updateControls()
  }
  private onPointerUp = (event: PointerEvent): void => { this.finishPointer(event, false) }
  private onPointerCancel = (event: PointerEvent): void => { this.finishPointer(event, true) }
  private onContextMenu = (event: MouseEvent): void => { event.preventDefault() }

  get activePointerIds(): number[] { return [...this.pointers.keys()] }
  get intent(): PlayerInputFrame {
    const movement = Number(this.held.has('KeyD')) - Number(this.held.has('KeyA'))
      + [...this.pointers.values()].reduce((sum, pointer) => sum + pointer.moveX, 0)
    return { moveX: Math.sign(movement) as -1 | 0 | 1,
      kickLeftPressed: [...this.pressed.values()].includes('left'), kickRightPressed: [...this.pressed.values()].includes('right') }
  }
  readFrame(): PlayerInputFrame { const frame = this.intent; this.pressed.clear(); return frame }

  private updateControls(): void {
    if (this.controls.steer) this.controls.steer.dataset.move = String(this.intent.moveX)
    for (const [element, action] of this.surfaces) {
      if (action === 'left' || action === 'right') element.classList.toggle('held', [...this.pointers.values()].some(p => p.element === element))
    }
  }

  clear = (): void => {
    this.held.clear(); this.pressed.clear()
    const previous = [...this.pointers]
    this.pointers.clear()
    for (const [id, pointer] of previous) if (pointer.element.hasPointerCapture(id)) pointer.element.releasePointerCapture(id)
    this.updateControls()
  }

  setEnabled(enabled: boolean): void {
    if (enabled !== this.enabled) this.clear()
    this.enabled = enabled
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.clear)
    window.removeEventListener('focusin', this.onFocusIn)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    for (const surface of this.surfaces.keys()) {
      surface.removeEventListener('pointerdown', this.onPointerDown)
      surface.removeEventListener('pointermove', this.onPointerMove)
      surface.removeEventListener('pointerup', this.onPointerUp)
      surface.removeEventListener('pointercancel', this.onPointerCancel)
      surface.removeEventListener('lostpointercapture', this.onPointerCancel)
      surface.removeEventListener('contextmenu', this.onContextMenu)
    }
    this.clear()
  }
}
