import { describe, expect, it } from 'vitest'
import { createVehicle } from '../src/entities/Vehicle'
import { ChainSystem } from '../src/systems/ChainSystem'
import { CollisionRouter } from '../src/physics/CollisionRouter'
import type { ContactEvent } from '../src/physics/CollisionRouter'
import type { DamageRequest } from '../src/systems/DamageSystem'

const kick = (targetId: string, eventId = 'kick-1', amount = 35): DamageRequest => ({ targetId, sourceId: 'player', eventId,
  chainId: eventId, amount, cause: 'kick', velocity: { x: 14, y: 1.4, z: 9 }, tick: 1 })
const contact = (a: string, b: string, tick = 2, speed = 10): ContactEvent => ({ a, b, tick, kind: 'start', relativeSpeed: speed,
  velocityA: { x: speed, y: 0, z: 0 }, velocityB: { x: 0, y: 0, z: 0 } })

describe('damage and destruction', () => {
  it('keeps nonlethal cars controlled, deduplicates attacks and destroys exactly once', () => {
    const car = createVehicle('car', 'car', 0, 0)
    const entities = new Map([[car.id, car]])
    const chain = new ChainSystem()
    chain.enqueue(kick('car')); chain.enqueue(kick('car'))
    expect(chain.resolve(entities)).toEqual([])
    expect(car.hp).toBe(30); expect(car.state).toBe('hitReaction')
    chain.enqueue(kick('car', 'kick-2')); chain.enqueue(kick('car', 'kick-3'))
    expect(chain.resolve(entities)).toHaveLength(1)
    expect(car.hp).toBe(0); expect(car.state).toBe('knockout'); expect(car.chainId).toBe('kick-2')
    expect(chain.defeated).toBe(1); expect(chain.log).toHaveLength(2)
  })

  it('propagates through 130 synthetic contacts without a depth cap', () => {
    const entities = new Map(Array.from({ length: 130 }, (_, i) => [`bike${i}`, createVehicle(`bike${i}`, 'bike', i * 2, 0)]))
    const chain = new ChainSystem(); const router = new CollisionRouter()
    chain.enqueue(kick('bike0')); chain.resolve(entities)
    for (let i = 1; i < 130; i++) {
      chain.contacts(router.route([contact(`bike${i - 1}`, `bike${i}`, i + 1)]), entities)
      expect(chain.resolve(entities)).toHaveLength(1)
    }
    expect(chain.chainKills.get('kick-1')).toBe(130)
    expect([...entities.values()].every(e => e.chainId === 'kick-1')).toBe(true)
  })

  it('small low-energy bodies cannot unconditionally defeat trucks', () => {
    const source = createVehicle('bike', 'bike', 0, 0); source.state = 'knockout'; source.chainId = 'root'
    const truck = createVehicle('truck', 'truck', 2, 0)
    const entities = new Map([[source.id, source], [truck.id, truck]])
    const chain = new ChainSystem(); const router = new CollisionRouter()
    chain.contacts(router.route([contact('bike', 'truck', 2, 8)]), entities)
    expect(chain.resolve(entities)).toEqual([]); expect(truck.hp).toBeGreaterThan(0)
  })

  it('resolves competing fatal sources consistently regardless of callback order', () => {
    const run = (reverse: boolean) => {
      const a = createVehicle('a', 'bike', 0, 0); a.state = 'knockout'; a.chainId = 'A'
      const c = createVehicle('c', 'bike', 4, 0); c.state = 'knockout'; c.chainId = 'C'
      const b = createVehicle('b', 'car', 2, 0)
      const entities = new Map([[a.id, a], [b.id, b], [c.id, c]])
      const chain = new ChainSystem(); const router = new CollisionRouter()
      const events = [contact('a', 'b', 2, 8), contact('c', 'b', 2, 8)]
      chain.contacts(router.route(reverse ? events.reverse() : events), entities); chain.resolve(entities)
      return b.chainId
    }
    expect(run(false)).toBe('C'); expect(run(true)).toBe('C')
  })

  it('explosions cascade once per entity with one damage event per target', () => {
    const entities = new Map([['a', createVehicle('a', 'barrel', 0, 0)], ['b', createVehicle('b', 'barrel', 1, 0)], ['c', createVehicle('c', 'car', 2, 0)]])
    const chain = new ChainSystem()
    chain.enqueue(kick('a')); chain.enqueue(kick('a'))
    expect(chain.resolve(entities)).toHaveLength(3)
    expect(chain.defeated).toBe(3)
    expect(chain.resolve(entities)).toEqual([])
    expect(chain.log.filter(e => e.targetId === 'b' && e.cause === 'explosion')).toHaveLength(1)
    expect([...entities.values()].every(e => e.chainId === 'kick-1')).toBe(true)
  })

  it('drops queued damage to removed lifetimes and terminates with no valid contacts', () => {
    const chain = new ChainSystem()
    chain.enqueue(kick('old-id'))
    expect(chain.resolve(new Map([['new-id', createVehicle('new-id', 'bike', 0, 0)]]))).toEqual([])
    expect(chain.log).toEqual([])
  })
})

describe('contact routing', () => {
  it('deduplicates reversed pairs and continued contact, permits collision after separation', () => {
    const router = new CollisionRouter()
    expect(router.route([contact('a', 'b'), contact('b', 'a')])).toHaveLength(1)
    expect(router.route([{ ...contact('a', 'b'), kind: 'continue' }, contact('a', 'b')])).toEqual([])
    router.route([{ ...contact('a', 'b', 3), kind: 'end' }])
    expect(router.route([contact('a', 'b', 4)])).toHaveLength(1)
  })
  it('does not turn resting contact into damage or leak recycled entity contacts', () => {
    const router = new CollisionRouter()
    expect(router.route([contact('a', 'b', 1, 1)])).toEqual([])
    expect(router.route([{ ...contact('a', 'b', 2, 10), kind: 'continue' }])).toEqual([])
    router.forget('a')
    expect(router.route([contact('a2', 'b', 3, 10)])).toHaveLength(1)
  })
})
