import { isAlive } from '../entities/Vehicle'
import type { ChainId, Vehicle, Velocity } from '../entities/Vehicle'
import type { ContactEvent } from '../physics/CollisionRouter'
import { DamageSystem } from './DamageSystem'
import type { DamageRequest, DamageResult } from './DamageSystem'
import { DestructionSystem } from './DestructionSystem'

export interface ChainRecord extends DamageResult { destroyed: boolean }
export interface Knockout { id: string; velocity: Velocity; chainId: ChainId }

export class ChainSystem {
  readonly log: ChainRecord[] = []
  readonly chainKills = new Map<ChainId, number>()
  defeated = 0
  bestChain = 0
  currentChain = '—'
  private readonly damage = new DamageSystem()
  private readonly destruction = new DestructionSystem()
  private readonly queue: DamageRequest[] = []

  enqueue(request: DamageRequest): void { this.queue.push(request) }

  contacts(events: readonly ContactEvent[], entities: ReadonlyMap<string, Vehicle>): void {
    // 本批碰撞只允许在步进开始前已击飞的物体传播，避免把普通车流接触追认成连锁。
    for (const contact of events) {
      for (const [sourceId, targetId, velocity] of [
        [contact.a, contact.b, contact.velocityA], [contact.b, contact.a, contact.velocityB],
      ] as const) {
        const source = entities.get(sourceId)
        const target = entities.get(targetId)
        if (!source || !target || source.state !== 'knockout' || !source.chainId || !isAlive(target)) continue
        if (contact.relativeSpeed < 3 || Math.hypot(velocity.x, velocity.y, velocity.z) < 3) continue
        const amount = Math.round((contact.relativeSpeed - 3) * source.massClass * 7 / target.resistance)
        this.enqueue({ eventId: contact.contactId!, sourceId, targetId, amount, cause: 'collision',
          chainId: source.chainId, velocity: { x: velocity.x * 0.88, y: 1.2, z: velocity.z * 0.88 },
          tick: contact.tick, relativeSpeed: contact.relativeSpeed })
      }
    }
  }

  resolve(entities: ReadonlyMap<string, Vehicle>): Knockout[] {
    const knocked: Knockout[] = []
    // 稳定顺序决定同一 tick 多个来源的致命归属；爆炸追加到队列尾部，避免递归。
    this.queue.sort((a, b) => a.tick - b.tick || a.targetId.localeCompare(b.targetId) || a.sourceId.localeCompare(b.sourceId) || a.eventId.localeCompare(b.eventId))
    for (let index = 0; index < this.queue.length; index++) {
      const request = this.queue[index]
      const target = entities.get(request.targetId)
      if (!target || target.state === 'despawned') continue
      if (request.cause !== 'kick' && !entities.has(request.sourceId)) continue
      const result = this.damage.apply(target, request)
      if (!result) continue
      const destroyed = this.destruction.resolve(target, result)
      this.currentChain = request.chainId
      this.log.push({ ...result, destroyed })
      if (this.log.length > 512) this.log.shift()
      if (!destroyed) continue
      this.defeated++
      const kills = (this.chainKills.get(request.chainId) ?? 0) + 1
      this.chainKills.set(request.chainId, kills)
      this.bestChain = Math.max(this.bestChain, kills)
      knocked.push({ id: target.id, velocity: request.velocity, chainId: request.chainId })
      if (target.explosive) this.explode(target, request, entities)
    }
    this.queue.length = 0
    return knocked
  }

  private explode(source: Vehicle, parent: DamageRequest, entities: ReadonlyMap<string, Vehicle>): void {
    for (const target of [...entities.values()].sort((a, b) => a.id.localeCompare(b.id))) {
      if (!isAlive(target)) continue
      const dx = target.x - source.x
      const dz = target.z - source.z
      const distance = Math.hypot(dx, dz)
      if (distance > 5) continue
      const scale = 11 / Math.max(distance, 0.5)
      this.enqueue({ eventId: `explosion:${source.id}`, sourceId: source.id, targetId: target.id,
        cause: 'explosion', amount: Math.round(110 * (1 - distance / 6)), chainId: parent.chainId,
        velocity: { x: dx * scale, y: 2.5, z: dz * scale }, tick: parent.tick })
    }
  }

  forget(id: string, entities: ReadonlyMap<string, Vehicle>): void {
    this.damage.forget(id)
    const active = new Set([...entities.values()].filter(e => e.state === 'knockout').map(e => e.chainId))
    for (const chain of this.chainKills.keys()) {
      if (this.chainKills.size <= 32) break
      if (!active.has(chain)) this.chainKills.delete(chain)
    }
  }

  reset(): void {
    this.queue.length = 0; this.log.length = 0; this.chainKills.clear(); this.damage.clear()
    this.defeated = 0; this.bestChain = 0; this.currentChain = '—'
  }
}
