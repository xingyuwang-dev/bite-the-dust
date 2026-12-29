import { kickConfig } from '../data/balance'
import type { PlayerInputFrame } from '../input/InputManager'

export type KickSide = -1 | 1
export type KickPhase = 'idle' | 'windup' | 'active' | 'recovery'

// 判定只依赖实体数据，替换占位模型不影响攻击规则。
export interface CombatTarget {
  id: string
  x: number
  z: number
  halfWidth: number
  halfLength: number
}

export interface KickHit {
  attackId: number
  targetId: string
  side: KickSide
}

export class CombatSystem {
  private elapsed = 0
  private attacking = false
  private readonly hitTargets = new Set<string>()
  attackId = 0
  side: KickSide = -1

  get duration(): number {
    return kickConfig.windup + kickConfig.active + kickConfig.recovery
  }

  get phase(): KickPhase {
    if (!this.attacking) return 'idle'
    if (this.elapsed < kickConfig.windup) return 'windup'
    if (this.elapsed < kickConfig.windup + kickConfig.active) return 'active'
    return 'recovery'
  }

  get cooldownRemaining(): number {
    return this.attacking ? Math.max(0, this.duration - this.elapsed) : 0
  }

  get extension(): number {
    if (!this.attacking) return 0
    if (this.phase === 'windup') return 0.25 * this.elapsed / kickConfig.windup
    if (this.phase === 'active') return 1
    return Math.max(0, (this.duration - this.elapsed) / kickConfig.recovery)
  }

  update(dt: number, input: PlayerInputFrame, player: { x: number; z: number }, targets: readonly CombatTarget[]): KickHit[] {
    if (!this.attacking && (input.kickLeftPressed || input.kickRightPressed)) {
      this.side = input.kickLeftPressed ? -1 : 1
      this.elapsed = 0
      this.attacking = true
      this.attackId++
      this.hitTargets.clear()
    }
    if (!this.attacking) return []

    const next = this.elapsed + dt
    const hits: KickHit[] = []
    // 用时间区间交集检测 Active，低帧率跨越整个窗口时也不会漏掉检测。
    if (next > kickConfig.windup && this.elapsed < kickConfig.windup + kickConfig.active) {
      for (const target of targets) {
        const lateral = (target.x - player.x) * this.side
        if (lateral + target.halfWidth < kickConfig.minReach || lateral - target.halfWidth > kickConfig.maxReach) continue
        if (Math.abs(target.z - player.z) > kickConfig.halfDepth + target.halfLength) continue
        if (this.hitTargets.has(target.id)) continue
        this.hitTargets.add(target.id)
        hits.push({ attackId: this.attackId, targetId: target.id, side: this.side })
      }
    }
    this.elapsed = next
    if (this.elapsed + 1e-9 >= this.duration) this.attacking = false
    return hits
  }
}
