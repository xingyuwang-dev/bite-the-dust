import type { PlatformAdapter } from './PlatformAdapter'

export class StandaloneAdapter implements PlatformAdapter {
  async initialize(): Promise<void> {}
  onGameplayStarted(): void {}
  onGameplayStopped(): void {}
  dispose(): void {}
}
