export interface PlayerInputFrame {
  moveX: -1 | 0 | 1
  kickLeftPressed: boolean
  kickRightPressed: boolean
}

export class InputManager {
  private readonly canvas: HTMLCanvasElement
  private readonly held = new Set<string>()
  private readonly pressed = new Set<string>()
  private enabled = false

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.clear)
    canvas.addEventListener('pointerdown', this.onPointerDown)
    canvas.addEventListener('contextmenu', this.onContextMenu)
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (!this.enabled || event.isComposing) return
    const element = event.target as HTMLElement | null
    if (element?.isContentEditable || element?.tagName === 'INPUT' || element?.tagName === 'TEXTAREA') return
    if (event.code === 'KeyA' || event.code === 'KeyD') {
      this.held.add(event.code)
    }
    if (!event.repeat && event.code === 'KeyQ') this.pressed.add('left')
    if (!event.repeat && event.code === 'KeyE') this.pressed.add('right')
  }

  private onKeyUp = (event: KeyboardEvent): void => {
    this.held.delete(event.code)
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (!this.enabled) return
    if (event.button === 0) this.pressed.add('left')
    if (event.button === 2) this.pressed.add('right')
  }

  private onContextMenu = (event: MouseEvent): void => {
    event.preventDefault()
  }

  readFrame(): PlayerInputFrame {
    const moveX = Number(this.held.has('KeyD')) - Number(this.held.has('KeyA'))
    const frame: PlayerInputFrame = {
      moveX: moveX as -1 | 0 | 1,
      kickLeftPressed: this.pressed.has('left'),
      kickRightPressed: this.pressed.has('right'),
    }
    this.pressed.clear()
    return frame
  }

  clear = (): void => {
    this.held.clear()
    this.pressed.clear()
  }

  setEnabled(enabled: boolean): void {
    if (enabled !== this.enabled) this.clear()
    this.enabled = enabled
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.clear)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('contextmenu', this.onContextMenu)
    this.clear()
  }
}
