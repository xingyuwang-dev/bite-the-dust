export interface PlatformAdapter {
  initialize(): Promise<void>
  onGameplayStarted(): void
  onGameplayStopped(): void
  dispose(): void
}
