import type { CombatTarget } from '../systems/CombatSystem'

export type EntityId = string
export type ChainId = string
export type VehicleKind = 'bike' | 'car' | 'truck' | 'barrel' | 'tank' | 'sign' | 'tree' | 'shack' | 'fragment'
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
  environment: boolean
}

export const vehicleSpecs = {
  bike: { hp: 30, width: 0.9, height: 1.7, length: 2.1, mass: 80, massClass: 1, resistance: 1 },
  car: { hp: 65, width: 1.8, height: 1.3, length: 3.5, mass: 240, massClass: 3, resistance: 1 },
  truck: { hp: 165, width: 2.3, height: 2.3, length: 4.8, mass: 560, massClass: 7, resistance: 1.1 },
  barrel: { hp: 25, width: 0.9, height: 1.2, length: 0.9, mass: 60, massClass: 1, resistance: 1 },
  tank: { hp: 45, width: 1.5, height: 1.8, length: 1.5, mass: 110, massClass: 2, resistance: 1 },
  sign: { hp: 35, width: 0.8, height: 2.6, length: 0.5, mass: 65, massClass: 1.2, resistance: 1 },
  tree: { hp: 70, width: 1.2, height: 3.6, length: 1.2, mass: 170, massClass: 2.5, resistance: 1 },
  shack: { hp: 100, width: 3, height: 3, length: 3.2, mass: 370, massClass: 4, resistance: 1.2 },
  fragment: { hp: 0, width: 1.05, height: 0.55, length: 1.1, mass: 75, massClass: 1.5, resistance: 1 },
} as const

export function createVehicle(id: string, kind: VehicleKind, x: number, z: number): Vehicle {
  const spec = vehicleSpecs[kind]
  return { id, kind, x, z, y: spec.height / 2, halfWidth: spec.width / 2, halfLength: spec.length / 2,
    height: spec.height, hp: spec.hp, maxHp: spec.hp, massClass: spec.massClass, resistance: spec.resistance,
    state: 'normal', reactionTime: 0, quietTime: 0, settledTime: 0,
    explosive: kind === 'barrel' || kind === 'tank',
    environment: kind === 'sign' || kind === 'tree' || kind === 'shack' }
}

export function isAlive(vehicle: Vehicle): boolean {
  return vehicle.state === 'normal' || vehicle.state === 'hitReaction'
}
