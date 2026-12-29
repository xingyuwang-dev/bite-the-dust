import { drivingConfig } from '../data/balance'

export class DrivingSystem {
  x = 0
  velocityX = 0
  travelDistance = 0

  update(dt: number, moveX: -1 | 0 | 1): void {
    const desired = moveX * drivingConfig.lateralSpeed
    const acceleration = moveX === 0 ? drivingConfig.braking : drivingConfig.acceleration
    const change = Math.min(Math.abs(desired - this.velocityX), acceleration * dt)
    this.velocityX += Math.sign(desired - this.velocityX) * change
    this.x += this.velocityX * dt
    this.x = Math.max(-drivingConfig.roadLimit, Math.min(drivingConfig.roadLimit, this.x))
    if (Math.abs(this.x) === drivingConfig.roadLimit && Math.sign(this.velocityX) === Math.sign(this.x)) {
      this.velocityX = 0
    }
    this.travelDistance += drivingConfig.cruiseSpeed * dt
  }
}
