import { describe, expect, it } from 'vitest'
import { CombatSystem } from '../src/systems/CombatSystem'
import type { CombatTarget } from '../src/systems/CombatSystem'
import type { PlayerInputFrame } from '../src/input/InputManager'

const neutral: PlayerInputFrame = { moveX: 0, kickLeftPressed: false, kickRightPressed: false }
const left = { ...neutral, kickLeftPressed: true }
const right = { ...neutral, kickRightPressed: true }
const player = { x: 0, z: 2 }
const target = (id: string, x: number, z = 2): CombatTarget => ({ id, x, z, halfWidth: 0.45, halfLength: 1 })
const targets = [target('left', -1.8), target('right', 1.8), target('far-x', -4), target('far-z', -1.8, 9)]

describe('kick rules', () => {
  it.each([30, 60, 144])('at %i FPS hits once per target and finishes at 0.6 seconds', fps => {
    const combat = new CombatSystem()
    const hits = []
    let time = 0
    hits.push(...combat.update(1 / fps, left, player, targets))
    time += 1 / fps
    while (combat.phase !== 'idle') {
      hits.push(...combat.update(1 / fps, neutral, player, targets))
      time += 1 / fps
    }
    expect(hits.map(hit => hit.targetId)).toEqual(['left'])
    expect(time).toBeGreaterThanOrEqual(combat.duration - 1e-8)
    expect(time).toBeLessThanOrEqual(combat.duration + 1 / fps)
  })

  it('shares cooldown across sides and ignores click spam during all phases', () => {
    const combat = new CombatSystem()
    const hits = []
    for (let frame = 0; frame < 36; frame++) {
      hits.push(...combat.update(1 / 60, frame === 0 ? left : right, player, targets))
    }
    expect(combat.attackId).toBe(1)
    expect(hits.map(hit => hit.targetId)).toEqual(['left'])
    for (let frame = 0; frame < 36; frame++) {
      hits.push(...combat.update(1 / 60, frame === 0 ? right : neutral, player, targets))
    }
    expect(combat.attackId).toBe(2)
    expect(hits.map(hit => hit.targetId)).toEqual(['left', 'right'])
  })

  it('a miss consumes the same cooldown and cannot queue another side', () => {
    const combat = new CombatSystem()
    combat.update(0.1, left, player, [])
    combat.update(0.1, right, player, [])
    expect(combat.attackId).toBe(1)
    expect(combat.cooldownRemaining).toBeCloseTo(0.4)
    combat.update(0.4, neutral, player, [])
    expect(combat.phase).toBe('idle')
    combat.update(0.01, neutral, player, targets)
    expect(combat.attackId).toBe(1)
  })

  it('checks the active interval even when one update crosses it', () => {
    const combat = new CombatSystem()
    expect(combat.update(0.5, left, player, targets).map(hit => hit.targetId)).toEqual(['left'])
  })

  it.each([30, 60, 144])('hits traffic entering the active window at %i FPS', fps => {
    const combat = new CombatSystem()
    const traffic = target('passing-bike', -1.8, 4.4)
    const hits = []
    for (let frame = 0; frame < fps; frame++) {
      traffic.z -= 3.2 / fps
      hits.push(...combat.update(1 / fps, frame === 0 ? left : neutral, player, [traffic]))
    }
    expect(hits.map(hit => hit.targetId)).toEqual(['passing-bike'])
  })

  it('uses player-relative positions and independently deduplicates multiple targets', () => {
    const combat = new CombatSystem()
    const near = [target('a', 1.8), target('b', 2), target('opposite', 5.8)]
    const hits = combat.update(0.2, left, { x: 3.6, z: 2 }, near)
    expect(hits.map(hit => hit.targetId)).toEqual(['a', 'b'])
    expect(combat.update(0.05, neutral, { x: 3.6, z: 2 }, near)).toEqual([])
  })
})
