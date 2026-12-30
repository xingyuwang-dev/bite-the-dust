import type { Vehicle } from '../entities/Vehicle'
import { isAlive } from '../entities/Vehicle'
import type { DamageResult } from './DamageSystem'

export class DestructionSystem {
  resolve(target: Vehicle, damage: DamageResult): boolean {
    if (!isAlive(target) || target.hp > 0) return false
    target.state = 'knockout'
    target.chainId = damage.chainId
    target.reactionTime = 0
    return true
  }
}
