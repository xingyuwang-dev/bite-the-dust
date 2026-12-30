import type { CombatTarget } from '../systems/CombatSystem'

export type EntityId = string
export type ChainId = string
export type VehicleKind = 'bike' | 'car' | 'truck' | 'barrel'
export type MotionState = 'normal' | 'hitReaction' | 'knockout' | 'settled' | 'despawned'
export interface Velocity { x: number; y: number; z: number }
export interface Vehicle extends CombatTarget {
  kind: VehicleKind
  hp: number
  maxHp: number
  massClass: number
  resistance: number
  state: MotionState
  chainId?: ChainId
  y: number
  height: number
  reactionTime: number
  quietTime: number
  settledTime: number
  explosive: boolean
}

export const vehicleSpecs = {
  bike: { hp: 30, width: 0.9, height: 1.7, length: 2.1, mass: 80, massClass: 1, resistance: 1 },
  car: { hp: 65, width: 1.8, height: 1.3, length: 3.5, mass: 240, massClass: 3, resistance: 1 },
  truck: { hp: 165, width: 2.3, height: 2.3, length: 4.8, mass: 560, massClass: 7, resistance: 1.1 },
  barrel: { hp: 25, width: 0.9, height: 1.2, length: 0.9, mass: 60, massClass: 1, resistance: 1 },
} as const

export function createVehicle(id: string, kind: VehicleKind, x: number, z: number): Vehicle {
  const spec = vehicleSpecs[kind]
  return { id, kind, x, z, y: spec.height / 2, halfWidth: spec.width / 2, halfLength: spec.length / 2,
    height: spec.height, hp: spec.hp, maxHp: spec.hp, massClass: spec.massClass, resistance: spec.resistance,
    state: 'normal', reactionTime: 0, quietTime: 0, settledTime: 0, explosive: kind === 'barrel' }
}

export function isAlive(vehicle: Vehicle): boolean {
  return vehicle.state === 'normal' || vehicle.state === 'hitReaction'
}
