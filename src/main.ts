import { Bootstrap } from './core/Bootstrap'

const bootstrap = new Bootstrap(document.querySelector<HTMLElement>('#app')!)
void bootstrap.start()
if (import.meta.hot) import.meta.hot.dispose(() => bootstrap.dispose())
