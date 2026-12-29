export const drivingConfig = {
  cruiseSpeed: 22,
  lateralSpeed: 5.4,
  acceleration: 28,
  braking: 38,
  roadLimit: 4.1,
  playerZ: 2,
  trafficSpeed: 18.8,
} as const

export const kickConfig = {
  windup: 0.12,
  active: 0.16,
  recovery: 0.32,
  minReach: 0.5,
  maxReach: 2.3,
  halfDepth: 0.85,
} as const

export const simulationStep = 1 / 60
