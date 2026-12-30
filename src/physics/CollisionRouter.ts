import type { EntityId, Velocity } from '../entities/Vehicle'

export interface ContactEvent {
  a: EntityId
  b: EntityId
  tick: number
  kind: 'start' | 'continue' | 'end'
  relativeSpeed: number
  velocityA: Velocity
  velocityB: Velocity
  contactId?: string
}

export class CollisionRouter {
  private readonly touching = new Set<string>()
  private sequence = 0

  route(events: readonly ContactEvent[]): ContactEvent[] {
    const accepted: ContactEvent[] = []
    const key = (event: ContactEvent): string => JSON.stringify([event.a, event.b].sort())
    for (const event of [...events].sort((a, b) => a.tick - b.tick || key(a).localeCompare(key(b)))) {
      const pair = key(event)
      if (event.kind === 'end') { this.touching.delete(pair); continue }
      if (event.kind !== 'start' || this.touching.has(pair)) continue
      this.touching.add(pair)
      if (!Number.isFinite(event.relativeSpeed) || event.relativeSpeed < 3) continue
      accepted.push({ ...event, contactId: `contact-${++this.sequence}` })
    }
    return accepted
  }

  forget(id: string): void {
    for (const pair of this.touching) if ((JSON.parse(pair) as string[]).includes(id)) this.touching.delete(pair)
  }
  clear(): void { this.touching.clear(); this.sequence = 0 }
}
