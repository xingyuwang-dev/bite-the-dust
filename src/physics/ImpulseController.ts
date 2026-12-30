import type { Knockout } from '../systems/ChainSystem'
import type { PhysicsWorld } from './PhysicsWorld'

export class ImpulseController {
  apply(world: PhysicsWorld, events: readonly Knockout[]): void {
    for (const event of events) world.launch(event.id, event.velocity)
  }
}
