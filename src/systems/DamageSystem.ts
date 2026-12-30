import type { ChainId, EntityId, Vehicle, Velocity } from '../entities/Vehicle'
import { isAlive } from '../entities/Vehicle'

export interface DamageRequest {
  eventId: string
  targetId: EntityId
  sourceId: EntityId
  amount: number
  cause: 'kick' | 'collision' | 'explosion'
  chainId: ChainId
  velocity: Velocity
  tick: number
  relativeSpeed?: number
}
export interface DamageResult extends DamageRequest { hpBefore: number; hpAfter: number }

export class DamageSystem {
  private readonly applied = new Map<EntityId, Set<string>>()

  apply(target: Vehicle, request: DamageRequest): DamageResult | undefined {
    if (!isAlive(target) || !Number.isFinite(request.amount) || request.amount <= 0) return
    const seen = this.applied.get(target.id) ?? new Set<string>()
    if (seen.has(request.eventId)) return
    seen.add(request.eventId)
    this.applied.set(target.id, seen)
    const hpBefore = target.hp
    target.hp = Math.max(0, hpBefore - request.amount)
    if (target.hp > 0) {
      target.state = 'hitReaction'
      target.reactionTime = 0.3
    }
    return { ...request, hpBefore, hpAfter: target.hp }
  }

  forget(id: EntityId): void { this.applied.delete(id) }
  clear(): void { this.applied.clear() }
}
