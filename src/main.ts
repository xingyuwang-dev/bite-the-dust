import './style.css'
import { GameApp } from './core/GameApp'

const root = document.querySelector<HTMLElement>('#app')!
const app = new GameApp(root)

void app.start().catch((error: unknown) => {
  app.dispose()
  console.error('Game startup failed', error)
  const message = error instanceof Error ? error.message : String(error)
  root.replaceChildren()
  const alert = document.createElement('div')
  alert.className = 'startup-error'
  alert.setAttribute('role', 'alert')
  alert.textContent = `Unable to start the prototype: ${message}`
  root.append(alert)
})

if (import.meta.hot) import.meta.hot.dispose(() => app.dispose())
