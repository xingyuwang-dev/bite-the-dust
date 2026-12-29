import { describe, expect, it } from 'vitest'
import { DrivingSystem } from '../src/systems/DrivingSystem'
import { drivingConfig } from '../src/data/balance'

describe('driving rules', () => {
  it.each([30, 60, 144])('tracks cruise distance and bounds at %i FPS', fps => {
    const driving = new DrivingSystem()
    for (let i = 0; i < fps * 10; i++) driving.update(1 / fps, 1)
    expect(driving.travelDistance).toBeCloseTo(drivingConfig.cruiseSpeed * 10)
    expect(driving.x).toBe(drivingConfig.roadLimit)
    expect(driving.velocityX).toBe(0)
    for (let i = 0; i < fps * 10; i++) driving.update(1 / fps, -1)
    expect(driving.x).toBe(-drivingConfig.roadLimit)
  })

  it('accelerates continuously and brakes after releasing input', () => {
    const driving = new DrivingSystem()
    driving.update(1 / 60, 1)
    expect(driving.velocityX).toBeGreaterThan(0)
    expect(driving.velocityX).toBeLessThan(drivingConfig.lateralSpeed)
    for (let i = 0; i < 10; i++) driving.update(1 / 60, 1)
    const before = driving.x
    for (let i = 0; i < 30; i++) driving.update(1 / 60, 0)
    expect(driving.x).toBeGreaterThan(before)
    expect(driving.velocityX).toBe(0)
    const stopped = driving.x
    driving.update(1, 0)
    expect(driving.x).toBe(stopped)
  })
})
